import type { CSSProperties } from "react";
import {
  Binary,
  Bot,
  Bug,
  Cpu,
  Database,
  Eye,
  Fingerprint,
  Flag,
  Globe,
  Hash,
  KeyRound,
  Lock,
  Network,
  Radar,
  Radio,
  ScanLine,
  Server,
  Shield,
  ShieldCheck,
  Terminal,
  Wifi,
  Zap,
  type LucideIcon,
} from "lucide-react";

/**
 * Notion-style cover generated from a seed (group / competition / user id):
 * a gradient from a fixed cyber palette, a pattern and scattered icons.
 * The same seed always gives the same banner.
 */

const ICONS: LucideIcon[] = [
  Shield, ShieldCheck, Terminal, Bug, Lock, KeyRound, Cpu, Wifi, Server, Fingerprint, Radar,
  Network, Binary, Bot, ScanLine, Globe, Database, Eye, Zap, Flag, Hash, Radio,
];

// [from, to] — deep, saturated pairs that keep white icons readable.
const PALETTES: [string, string][] = [
  ["#0b1a3a", "#1d4ed8"], // blue
  ["#03211f", "#0f766e"], // teal
  ["#04210f", "#15803d"], // green
  ["#170f3d", "#6d28d9"], // violet
  ["#2a0a33", "#be185d"], // magenta
  ["#2a1605", "#c2410c"], // amber
  ["#06233a", "#0891b2"], // cyan
  ["#26070b", "#b91c1c"], // red
];

const PATTERNS = ["grid", "dots", "diag", "circuit"] as const;

function hash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function patternStyle(kind: (typeof PATTERNS)[number]): CSSProperties {
  const line = "rgba(255,255,255,0.09)";
  switch (kind) {
    case "grid":
      return {
        backgroundImage: `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`,
        backgroundSize: "22px 22px",
      };
    case "dots":
      return {
        backgroundImage: "radial-gradient(rgba(255,255,255,0.18) 1px, transparent 1.4px)",
        backgroundSize: "14px 14px",
      };
    case "diag":
      return {
        backgroundImage: `repeating-linear-gradient(135deg, ${line} 0 1px, transparent 1px 12px)`,
      };
    case "circuit":
      return {
        backgroundImage: `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px), radial-gradient(rgba(255,255,255,0.22) 1.5px, transparent 2px)`,
        backgroundSize: "44px 44px, 44px 44px, 44px 44px",
        backgroundPosition: "0 0, 0 0, -1px -1px",
      };
  }
}

export function CoverBanner({
  seed,
  height = 96,
  className = "",
  label,
}: {
  seed: string;
  height?: number;
  className?: string;
  /** Optional small mono label in the corner (e.g. a join code or status). */
  label?: React.ReactNode;
}) {
  const h = hash(seed);
  const rand = rng(h);
  const [from, to] = PALETTES[h % PALETTES.length];
  const pattern = PATTERNS[(h >>> 4) % PATTERNS.length];
  const angle = 100 + Math.floor(rand() * 80);
  const Big = ICONS[(h >>> 8) % ICONS.length];

  // Scatter icons on a jittered 8x2 grid (skipping cells) so they never pile up.
  const cols = 8;
  const rows = height > 120 ? 3 : 2;
  const small: { Icon: LucideIcon; x: number; y: number; size: number; rot: number; op: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 2; c++) {
      if (rand() < 0.45) continue;
      small.push({
        Icon: ICONS[Math.floor(rand() * ICONS.length)],
        x: ((c + 0.2 + rand() * 0.6) / cols) * 100,
        y: ((r + 0.2 + rand() * 0.6) / rows) * 100,
        size: 12 + Math.floor(rand() * 10),
        rot: Math.floor(rand() * 40) - 20,
        op: 0.14 + rand() * 0.2,
      });
    }
  }

  return (
    <div
      className={`cover-banner ${className}`}
      style={{ height, background: `linear-gradient(${angle}deg, ${from}, ${to})` }}
      aria-hidden
    >
      <div className="cover-pattern" style={patternStyle(pattern)} />
      {small.map(({ Icon, x, y, size, rot, op }, i) => (
        <Icon
          key={i}
          size={size}
          strokeWidth={1.75}
          className="cover-icon"
          style={{ left: `${x}%`, top: `${y}%`, opacity: op, transform: `translate(-50%, -50%) rotate(${rot}deg)` }}
        />
      ))}
      <Big
        size={Math.round(height * 0.72)}
        strokeWidth={1.25}
        className="cover-icon cover-icon-big"
        style={{ right: "6%", top: "50%", transform: "translateY(-50%) rotate(-8deg)" }}
      />
      {label ? <span className="cover-label">{label}</span> : null}
    </div>
  );
}

/** Small square avatar in the same style (users without a picture). */
export function SeedAvatar({ seed, size = 36 }: { seed: string; size?: number }) {
  const h = hash(seed);
  const [from, to] = PALETTES[h % PALETTES.length];
  const Icon = ICONS[(h >>> 8) % ICONS.length];
  return (
    <span
      className="seed-avatar"
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${from}, ${to})` }}
      aria-hidden
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={1.75} />
    </span>
  );
}
