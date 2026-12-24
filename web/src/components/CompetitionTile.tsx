import type { MessageKey } from "@/i18n/messages";
import { Link } from "react-router-dom";
import { Clock, Swords, Users } from "lucide-react";
import type { Competition } from "@/lib/api";
import { useI18n } from "@/i18n";
import { CoverBanner } from "@/components/CoverBanner";

/** Status key → message key; unknown statuses are shown as they are. */
export function competitionStatusKey(status: string): MessageKey | null {
  switch (status) {
    case "draft":
      return "comp_status_draft";
    case "live":
    case "running":
      return "comp_status_live";
    case "ended":
      return "comp_status_ended";
    default:
      return null;
  }
}

export function CompetitionTile({
  comp,
  to,
  action,
  showCode = false,
}: {
  comp: Competition;
  to: string;
  action?: React.ReactNode;
  showCode?: boolean;
}) {
  const { t } = useI18n();
  const key = competitionStatusKey(comp.status);
  const live = comp.status === "live" || comp.status === "running";
  return (
    <div className="tile-card banner-card" style={{ position: "relative" }}>
      <Link to={to} className="tile-link banner-card-link">
        <CoverBanner
          seed={comp.id}
          height={150}
          label={
            <span className={`comp-status${live ? " is-live" : ""}`}>
              {key ? t(key) : comp.status}
            </span>
          }
        />
        <div className="banner-card-body">
          <div className="banner-card-title">
            <strong>
              <Swords size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
              {comp.name}
            </strong>
          </div>
          <div className="tile-meta">
            {comp.max_teams ? (
              <span>
                <Users size={14} /> {comp.max_teams} {t("max_teams").toLowerCase()}
              </span>
            ) : null}
            {comp.duration_min ? (
              <span>
                <Clock size={14} /> {comp.duration_min} {t("minutes")}
              </span>
            ) : null}
            {showCode && comp.join_code ? <code className="font-mono">{comp.join_code}</code> : null}
          </div>
        </div>
      </Link>
      {action ? <div className="banner-card-action">{action}</div> : null}
    </div>
  );
}
