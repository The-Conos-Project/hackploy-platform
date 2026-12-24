import { useEffect, useMemo, useState } from "react";
import { toastLoadError } from "@/lib/loadError";
import { Trophy } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import type { LeaderboardBoard } from "@/lib/api";
import { getLeaderboard } from "@/lib/platform";
import { useI18n } from "@/i18n";
import { Shell } from "@/components/Shell";
import { PageTabs } from "@/components/PageTabs";
import { Link } from "react-router-dom";
import { SeedAvatar } from "@/components/CoverBanner";

export function LeaderboardPage({ role }: { role: "admin" | "student" }) {
  const { t } = useI18n();
  const [boards, setBoards] = useState<LeaderboardBoard[]>([]);
  const [active, setActive] = useState("");

  useEffect(() => {
    void getLeaderboard()
      .then((list) => {
        setBoards(list);
        setActive((prev) => prev || list[0]?.group_id || "");
      })
      .catch((cause) => toastLoadError(cause, t));
  }, []);

  const tabs = useMemo(
    () => boards.map((b) => ({ id: b.group_id, label: b.group_name })),
    [boards],
  );

  const board = useMemo(
    () => boards.find((b) => b.group_id === active) ?? boards[0] ?? null,
    [boards, active],
  );

  return (
    <Shell role={role}>
      <div className="page-head">
        <div>
          <h1 style={{ margin: 0 }}>{t("nav_leaderboard")}</h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>{t("leaderboard_body")}</p>
        </div>
      </div>

      {boards.length === 0 ? (
        <EmptyState fill icon={Trophy} title={t("no_leaderboard")} hint={t("no_leaderboard_hint")} />
      ) : (
        <section className="card body-with-tabs">
          <PageTabs
            tabs={tabs}
            active={board?.group_id || active}
            onChange={setActive}
            label={t("nav_classes")}
          />
          {board ? (
            <div className="tab-panel lb">
              {board.rows.length === 0 ? (
                <div className="tab-empty">
                  <Trophy size={24} className="tab-empty-icon" aria-hidden />
                  <p className="empty-title">{t("no_scores")}</p>
                  <p className="empty-hint">{t("no_scores_hint")}</p>
                </div>
              ) : (
                <>
                  <div className="lb-podium">
                    {[1, 0, 2].map((idx) => {
                      const row = board.rows[idx];
                      if (!row) return <div key={idx} className="lb-podium-slot is-empty" />;
                      return (
                        <Link
                          key={row.user_id}
                          to={`/u/${row.username}`}
                          className={`lb-podium-slot place-${idx + 1}`}
                        >
                          <span className="lb-place font-mono">#{idx + 1}</span>
                          <SeedAvatar seed={`user:${row.username}`} size={idx === 0 ? 68 : 54} />
                          <strong>{row.username}</strong>
                          <span className="lb-points font-mono">
                            {row.points} <span className="small-text">{t("points")}</span>
                          </span>
                          <span className="small-text">
                            {row.solved} {t("solved").toLowerCase()}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                  <table className="table lb-table">
                    <thead>
                      <tr>
                        <th style={{ width: 64 }}>#</th>
                        <th>{t("username")}</th>
                        <th style={{ textAlign: "right" }}>{t("solved")}</th>
                        <th style={{ textAlign: "right" }}>{t("points")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {board.rows.map((row, i) => (
                        <tr key={row.user_id}>
                          <td className="font-mono lb-rank">{String(i + 1).padStart(2, "0")}</td>
                          <td>
                            <Link to={`/u/${row.username}`} className="lb-user">
                              <SeedAvatar seed={`user:${row.username}`} size={28} />
                              <span className="font-mono">{row.username}</span>
                            </Link>
                          </td>
                          <td className="font-mono" style={{ textAlign: "right" }}>{row.solved}</td>
                          <td className="font-mono lb-score" style={{ textAlign: "right" }}>{row.points}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          ) : null}
        </section>
      )}
    </Shell>
  );
}
