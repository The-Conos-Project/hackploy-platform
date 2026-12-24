import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Maximize2,
  Minimize2,
  Minus,
  TerminalSquare,
  X,
  type LucideIcon,
} from "lucide-react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import type { LabInstance } from "@/lib/api";
import { useI18n } from "@/i18n";

/*
 * Browser terminals for running labs. The server opens a real SSH session to
 * the lab (same user and password as `ssh -p PORT user@host`) and streams it
 * over a WebSocket, so this is the student's actual shell, not an emulation.
 *
 * Shells live in a bottom taskbar like a desktop tray: each open shell has a
 * tab; clicking it shows or hides the docked panel, and a hidden shell keeps
 * its session.
 */

type ShellTab = { id: string; title: string };
type ShellState = { tabs: ShellTab[]; active: string | null; max: boolean };

let state: ShellState = { tabs: [], active: null, max: false };
const listeners = new Set<() => void>();
const set = (next: Partial<ShellState>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};

export function openWebShell(lab: Pick<LabInstance, "id"> & { title?: string }) {
  const tabs = state.tabs.some((t) => t.id === lab.id)
    ? state.tabs
    : [...state.tabs, { id: lab.id, title: lab.title || "" }];
  set({ tabs, active: lab.id });
}

function toggleShell(id: string) {
  set({ active: state.active === id ? null : id });
}

function closeShell(id: string) {
  const tabs = state.tabs.filter((t) => t.id !== id);
  set({ tabs, active: state.active === id ? null : state.active });
}

function useShells() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}

/** Keys that are hard to type on a phone keyboard. */
const KEYS: { label: string; seq: string; icon?: LucideIcon }[] = [
  { label: "Tab", seq: "\t" },
  { label: "Ctrl+C", seq: "\x03" },
  { label: "Ctrl+D", seq: "\x04" },
  { label: "Esc", seq: "\x1b" },
  { label: "Up", icon: ArrowUp, seq: "\x1b[A" },
  { label: "Down", icon: ArrowDown, seq: "\x1b[B" },
  { label: "Left", icon: ArrowLeft, seq: "\x1b[D" },
  { label: "Right", icon: ArrowRight, seq: "\x1b[C" },
  { label: "|", seq: "|" },
  { label: "~", seq: "~" },
  { label: "/", seq: "/" },
];

type Conn = "connecting" | "open" | "closed";

export function WebShellHost() {
  const { t } = useI18n();
  const { tabs, active, max } = useShells();
  const [conn, setConn] = useState<Record<string, Conn>>({});

  useEffect(() => {
    document.body.classList.toggle("has-shell-tray", tabs.length > 0);
    return () => document.body.classList.remove("has-shell-tray");
  }, [tabs.length]);

  if (tabs.length === 0) return null;

  return (
    <>
      {tabs.map((tab) => (
        <ShellPanel
          key={tab.id}
          tab={tab}
          visible={active === tab.id}
          max={max}
          onConn={(c) => setConn((m) => ({ ...m, [tab.id]: c }))}
        />
      ))}
      <nav className="shell-tray" aria-label={t("web_shell")}>
        <span className="shell-tray-label font-mono">
          <TerminalSquare size={14} /> {t("web_shell")}
        </span>
        {tabs.map((tab) => (
          <div key={tab.id} className={`shell-tray-item${active === tab.id ? " is-active" : ""}`}>
            <button type="button" className="shell-tray-open" onClick={() => toggleShell(tab.id)}>
              <span className={`webshell-dot is-${conn[tab.id] ?? "connecting"}`} aria-hidden />
              <span className="font-mono">{tab.title || t("web_shell")}</span>
            </button>
            <button
              type="button"
              className="shell-tray-close"
              onClick={() => closeShell(tab.id)}
              aria-label={t("close")}
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </nav>
    </>
  );
}

function ShellPanel({
  tab,
  visible,
  max,
  onConn,
}: {
  tab: ShellTab;
  visible: boolean;
  max: boolean;
  onConn: (c: Conn) => void;
}) {
  const { t } = useI18n();
  const hostRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const [conn, setConnLocal] = useState<Conn>("connecting");
  const [attempt, setAttempt] = useState(0);
  const onConnRef = useRef(onConn);
  onConnRef.current = onConn;

  const setConn = (c: Conn) => {
    setConnLocal(c);
    onConnRef.current(c);
  };

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const css = getComputedStyle(document.documentElement);
    const term = new Terminal({
      cursorBlink: true,
      fontFamily: '"JetBrains Mono", ui-monospace, monospace',
      fontSize: window.innerWidth < 640 ? 12 : 14,
      lineHeight: 1.2,
      scrollback: 5000,
      theme: {
        background: "#070a14",
        foreground: "#e6e9f2",
        cursor: css.getPropertyValue("--signal").trim() || "#4ade80",
        selectionBackground: "#2a3150",
        green: "#4ade80",
        brightGreen: "#86efac",
        blue: "#60a5fa",
        brightBlue: "#93c5fd",
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(el);
    termRef.current = term;
    fitRef.current = fit;

    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}/api/v1/labs/${encodeURIComponent(tab.id)}/shell`);
    ws.binaryType = "arraybuffer";
    wsRef.current = ws;

    const send = (msg: object) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    };
    const resize = () => {
      if (!el.offsetParent) return; // hidden: keep the last size
      fit.fit();
      send({ t: "r", c: term.cols, r: term.rows });
    };

    ws.onopen = () => {
      setConn("open");
      resize();
      term.focus();
    };
    ws.onmessage = (ev) => {
      if (ev.data instanceof ArrayBuffer) term.write(new Uint8Array(ev.data));
      else term.write(String(ev.data));
    };
    ws.onclose = () => setConn("closed");
    const sub = term.onData((d) => send({ t: "i", d }));

    const ro = new ResizeObserver(() => resize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      sub.dispose();
      ws.close();
      term.dispose();
      wsRef.current = null;
      termRef.current = null;
      fitRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, attempt]);

  // Refit and focus when the panel is shown again.
  useEffect(() => {
    if (!visible) return;
    const id = requestAnimationFrame(() => {
      fitRef.current?.fit();
      const term = termRef.current;
      const ws = wsRef.current;
      if (term && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ t: "r", c: term.cols, r: term.rows }));
      }
      term?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [visible, max]);

  const press = (seq: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: "i", d: seq }));
    termRef.current?.focus();
  };

  return (
    <section
      className={`shell-dock${max ? " is-max" : ""}`}
      hidden={!visible}
      aria-label={`${t("web_shell")} ${tab.title}`}
    >
      <div className="webshell-head">
        <span className={`webshell-dot is-${conn}`} aria-hidden />
        <TerminalSquare size={16} />
        <strong className="font-mono">{tab.title || t("web_shell")}</strong>
        <span className="webshell-state small-text">
          {conn === "connecting" ? t("shell_connecting") : conn === "open" ? t("shell_connected") : t("shell_closed")}
        </span>
        <div className="webshell-actions">
          {conn === "closed" ? (
            <button
              type="button"
              className="secondary btn-compact"
              onClick={() => {
                setConn("connecting");
                setAttempt((n) => n + 1);
              }}
            >
              {t("shell_reconnect")}
            </button>
          ) : null}
          <button type="button" className="icon-btn" onClick={() => toggleShell(tab.id)} aria-label={t("shell_minimize")}>
            <Minus size={16} />
          </button>
          <button type="button" className="icon-btn" onClick={() => set({ max: !max })} aria-label={t("shell_fullscreen")}>
            {max ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          <button type="button" className="icon-btn" onClick={() => closeShell(tab.id)} aria-label={t("close")}>
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="webshell-body" ref={hostRef} />
      <div className="webshell-keys">
        {KEYS.map((k) => (
          <button key={k.label} type="button" onClick={() => press(k.seq)} className="font-mono" aria-label={k.label}>
            {k.icon ? <k.icon size={14} /> : k.label}
          </button>
        ))}
      </div>
    </section>
  );
}
