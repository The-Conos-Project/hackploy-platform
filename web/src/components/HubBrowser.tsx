import { useEffect, useState } from "react";
import { Download, Flag, Layers, RefreshCw, CloudOff } from "lucide-react";
import { toast } from "sonner";
import { api, type HubPack } from "@/lib/api";
import { errorText } from "@/lib/errorText";
import { buildStatusKey } from "@/lib/buildStatus";
import { useI18n } from "@/i18n";
import { CoverBanner } from "./CoverBanner";
import { EmptyState } from "./EmptyState";

/** Published Hackploy Hub packs, installable with one click. */
export function HubBrowser({ onImported }: { onImported: () => void }) {
  const { t } = useI18n();
  const [packs, setPacks] = useState<HubPack[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = async (refresh = false) => {
    try {
      const res = await api.hub(refresh);
      setPacks(res.packages);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const install = async (p: HubPack) => {
    setBusy(p.name);
    try {
      await api.importHub(p.name);
      toast.success(t("hub_installed_toast"));
      onImported();
      await load();
    } catch (cause) {
      toast.error(errorText(cause));
    } finally {
      setBusy(null);
    }
  };

  if (failed) {
    return (
      <EmptyState
        fill
        icon={CloudOff}
        title={t("hub_unavailable")}
        action={
          <button type="button" className="btn-compact secondary" onClick={() => void load(true)}>
            <RefreshCw size={14} /> {t("hub_refresh")}
          </button>
        }
      />
    );
  }

  return (
    <div className="hub">
      <div className="hub-head">
        <p className="muted" style={{ margin: 0 }}>{t("hub_intro")}</p>
        <button
          type="button"
          className="btn-compact secondary"
          disabled={refreshing}
          onClick={async () => {
            setRefreshing(true);
            await load(true);
            setRefreshing(false);
          }}
        >
          <RefreshCw size={14} className={refreshing ? "spin" : undefined} /> {t("hub_refresh")}
        </button>
      </div>

      <div className="hub-grid">
        {packs === null
          ? Array.from({ length: 6 }, (_, i) => <div key={i} className="hub-card is-skeleton" />)
          : packs.map((p) => {
              const status = p.build_status ? buildStatusKey(p.build_status) : null;
              return (
                <article key={p.name} className={`hub-card${p.imported ? " is-installed" : ""}`}>
                  <CoverBanner seed={`hub:${p.name}`} height={64} />
                  <div className="hub-card-body">
                    <div className="hub-card-title">
                      <strong>{p.display_name}</strong>
                      <code>{p.name}</code>
                    </div>
                    <p className="hub-card-desc" title={p.description}>
                      {p.description}
                    </p>
                    <div className="hub-card-meta">
                      {p.stations ? (
                        <span>
                          <Layers size={13} aria-hidden /> {p.stations} {t("hub_stations")}
                        </span>
                      ) : null}
                      {p.points ? (
                        <span className="points-yellow">
                          <Flag size={13} aria-hidden /> {p.points} {t("hub_points")}
                        </span>
                      ) : null}
                    </div>
                    <div className="hub-card-foot">
                      {p.imported ? (
                        <span className={`status-badge status-${p.build_status === "ready" ? "success" : p.build_status === "failed" ? "failed" : "building"}`}>
                          {t("hub_status_installed")}
                          {status ? ` · ${t(status)}` : ""}
                        </span>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        className={p.imported ? "btn-compact secondary" : "btn-compact"}
                        disabled={busy !== null}
                        onClick={() => void install(p)}
                      >
                        <Download size={14} />
                        {busy === p.name ? t("hub_installing") : p.imported ? t("hub_reinstall") : t("hub_install")}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
      </div>
    </div>
  );
}
