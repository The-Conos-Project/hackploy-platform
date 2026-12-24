import { useEffect, useMemo, useState } from "react";
import { toastLoadError } from "@/lib/loadError";
import { Link, useParams } from "react-router-dom";
import { ChevronRight, Droplets, Flag, Layers, Plus, Trash2, Trophy, UserRound, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { api, type Challenge, type Group, type GroupAssignment } from "@/lib/api";
import { getGroup, listChallenges, listUsers } from "@/lib/platform";
import { challengePoints } from "@/lib/challengeMeta";
import { CoverBanner, SeedAvatar } from "@/components/CoverBanner";
import { useI18n } from "@/i18n";
import { Shell } from "@/components/Shell";
import { PageTabs } from "@/components/PageTabs";
import { AssignLabsModal, type AssignmentDraft } from "@/components/AssignLabsModal";
import { copyText } from "@/lib/clipboard";

type BoardRow = {
  user_id: string;
  username: string;
  points: number;
  solved: number;
  first_bloods: number;
};

export function AdminGroupDetailPage() {
  const { id = "" } = useParams();
  const { t } = useI18n();
  const [group, setGroup] = useState<Group | null>(null);
  const [allChallenges, setAllChallenges] = useState<Challenge[]>([]);
  const [assignments, setAssignments] = useState<GroupAssignment[]>([]);
  const [users, setUsers] = useState<{ id: string; username: string; path: string }[]>([]);
  const [board, setBoard] = useState<BoardRow[]>([]);
  const [assignOpen, setAssignOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState("assignments");

  const load = async () => {
    const [g, c, u, stats, asg] = await Promise.all([
      getGroup(id),
      listChallenges().catch(() => [] as Challenge[]),
      listUsers().catch(() => [] as { id: string; username: string; path: string }[]),
      api.groupSetStats(id).catch(() => null),
      api.listAssignments(id).catch(() => ({ assignments: [] as GroupAssignment[] })),
    ]);
    setGroup(g);
    setAllChallenges(c);
    setUsers(u);
    setBoard(stats?.board ?? []);
    setAssignments(asg.assignments ?? []);
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setNotFound(false);
    void load()
      .catch((cause) => {
        if (!alive) return;
        setNotFound(true);
        toastLoadError(cause, t);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const challengeMap = useMemo(() => {
    const m = new Map<string, Challenge>();
    for (const ch of allChallenges) m.set(ch.id, ch);
    return m;
  }, [allChallenges]);

  const members = useMemo(() => {
    if (!group) return [];
    const map = new Map(users.map((u) => [u.id, u]));
    return group.member_ids.map((mid) => map.get(mid) ?? { id: mid, username: mid, path: `/u/${mid}` });
  }, [group, users]);

  const tabs = useMemo(
    () => [
      { id: "assignments", label: t("tab_assignments") },
      { id: "board", label: t("tab_board") },
      { id: "members", label: t("tab_members") },
    ],
    [t],
  );

  const onCreateAssignment = async (draft: AssignmentDraft) => {
    setBusy(true);
    try {
      await api.createAssignment(id, {
        set_key: draft.set_key,
        display_name: draft.display_name,
        deadline_at: draft.deadline_at || undefined,
        challenge_ids: draft.challenge_ids,
      });
      toast.success(t("labs_assigned"));
      setAssignOpen(false);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "save failed");
    } finally {
      setBusy(false);
    }
  };

  const removeAssignment = async (aid: string) => {
    setBusy(true);
    try {
      await api.deleteAssignment(id, aid);
      toast.success(t("labs_assigned"));
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "delete failed");
    } finally {
      setBusy(false);
    }
  };

  const totalTasks = assignments.reduce((n, a) => n + a.challenge_ids.length, 0);
  const totalSolves = board.reduce((n, r) => n + r.solved, 0);
  const leader = board.length > 0 && board[0].points > 0 ? board[0] : null;

  return (
    <Shell role="admin">
      <p className="small-text" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
        <Link to="/admin/groups">{t("nav_classes")}</Link>
        <ChevronRight size={14} aria-hidden />
        <span>{loading ? "…" : group?.name || t("not_found_title")}</span>
      </p>

      {loading ? (
        <p className="muted">{t("loading")}</p>
      ) : notFound || !group ? (
        <section className="card">
          <h1 style={{ marginTop: 0 }}>{t("not_found_title")}</h1>
          <p className="muted">{t("not_found_body")}</p>
          <Link to="/admin/groups">{t("nav_classes")}</Link>
        </section>
      ) : (
        <>
          <section className="pf-head gd-head">
            <CoverBanner seed={group.id} height={180} />
            <div className="pf-id">
              <div className="pf-avatar">
                <SeedAvatar seed={group.id} size={96} />
              </div>
              <div className="pf-name">
                <h1 style={{ margin: 0 }}>{group.name}</h1>
                <div className="group-id-row">
                  <span className="small-text">{t("join_code")}</span>
                <code
                  className="font-mono group-id-value code-copy"
                  title={t("copy")}
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    void copyText(group.join_code)
                      .then(() => toast.success(t("copied")))
                      .catch(() => toast.error(t("copy_failed")))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      void copyText(group.join_code)
                        .then(() => toast.success(t("copied")))
                        .catch(() => toast.error(t("copy_failed")));
                    }
                  }}
                >
                  {group.join_code}
                </code>
                </div>
              </div>
              <button
                type="button"
                className="btn-compact gd-action"
                onClick={() => setAssignOpen(true)}
              >
                <Plus size={16} /> {t("assign_new")}
              </button>
            </div>
          </section>

          <div className="pf-stats gd-stats">
            <div className="pf-stat">
              <UsersRound size={20} />
              <div className="pf-stat-value font-mono">{members.length}</div>
              <div className="small-text">{t("gd_students")}</div>
            </div>
            <div className="pf-stat">
              <Layers size={20} />
              <div className="pf-stat-value font-mono">
                {assignments.length}
                <span className="ov-stat-of">/ {totalTasks} {t("challenges_count")}</span>
              </div>
              <div className="small-text">{t("sets")}</div>
            </div>
            <div className="pf-stat">
              <Flag size={20} />
              <div className="pf-stat-value font-mono">{totalSolves}</div>
              <div className="small-text">{t("gd_solves")}</div>
            </div>
            <div className="pf-stat">
              <Trophy size={20} />
              {leader ? (
                <Link to={`/u/${leader.username}`} className="gd-leader">
                  <SeedAvatar seed={`user:${leader.username}`} size={30} />
                  <span className="font-mono">{leader.username}</span>
                </Link>
              ) : (
                <div className="pf-stat-value font-mono">-</div>
              )}
              <div className="small-text">{t("gd_leader")}</div>
            </div>
          </div>

          <section className="card body-with-tabs">
            <PageTabs tabs={tabs} active={tab} onChange={setTab} />

            {tab === "assignments" ? (
              <div className="tab-panel">
                {assignments.length === 0 ? (
                  <div className="tab-empty">
                    <Layers size={28} className="tab-empty-icon" aria-hidden />
                    <p className="muted" style={{ margin: 0 }}>
                      {t("no_assigned_labs")}
                    </p>
                  </div>
                ) : (
                  <div className="assign-list">
                    {assignments.map((a) => {
                      const items = a.challenge_ids
                        .map((cid) => challengeMap.get(cid))
                        .filter(Boolean) as Challenge[];
                      const points = items.reduce((s, ch) => s + challengePoints(ch.flags), 0);
                      const setPath = a.set_key || a.display_name;
                      const locked =
                        a.deadline_at && new Date(a.deadline_at).getTime() < Date.now();
                      return (
                        <div key={a.id} className="assign-row admin-assign-row">
                          <Link
                            to={`/admin/groups/${group.id}/sets/${encodeURIComponent(setPath)}`}
                            className="assign-row-main"
                          >
                            <div className="assign-row-icon">
                              <Layers size={18} />
                            </div>
                            <div className="assign-row-body">
                              <strong>{a.display_name || a.set_key}</strong>
                              <div className="small-text">
                                {items.length} {t("challenges_count")} · {points} {t("points")}
                                {a.deadline_at
                                  ? ` · ${new Date(a.deadline_at).toLocaleString()}`
                                  : ""}
                              </div>
                            </div>
                            <span className="assign-row-status">
                              {locked ? t("assignment_locked") : t("open")}
                            </span>
                          </Link>
                          <button
                            type="button"
                            className="btn-compact secondary assign-row-action"
                            disabled={busy}
                            title={t("unassign_set")}
                            onClick={() => void removeAssignment(a.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}

            {tab === "board" ? (
              <div className="tab-panel">
                <div className="row" style={{ marginBottom: 12 }}>
                  <strong>{t("group_scoreboard")}</strong>
                  <span className="small-text">
                    {board.length} {t("players")}
                  </span>
                </div>
                {board.length === 0 ? (
                  <div className="tab-empty">
                    <Droplets size={28} className="tab-empty-icon" aria-hidden />
                    <p className="muted" style={{ margin: 0 }}>
                      {t("no_scores")}
                    </p>
                  </div>
                ) : (
                  <div className="set-board">
                    <div className="set-board-head">
                      <span>#</span>
                      <span>{t("username")}</span>
                      <span>{t("solved")}</span>
                      <span>{t("first_bloods")}</span>
                      <span>{t("points")}</span>
                    </div>
                    {board.map((row, i) => (
                      <div key={row.user_id} className="set-board-row">
                        <span className="font-mono">{i + 1}</span>
                        <span className="gd-user">
                          <SeedAvatar seed={`user:${row.username}`} size={26} />
                          <strong>{row.username}</strong>
                          {row.first_bloods > 0 ? (
                            <span className="fb-tag">
                              <Droplets size={10} /> {row.first_bloods}
                            </span>
                          ) : null}
                        </span>
                        <span className="font-mono">{row.solved}</span>
                        <span className="font-mono">{row.first_bloods}</span>
                        <span className="font-mono points-yellow">{row.points}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {tab === "members" ? (
              <div className="tab-panel">
                {members.length === 0 ? (
                  <div className="tab-empty">
                    <UserRound size={28} className="tab-empty-icon" aria-hidden />
                    <p className="muted" style={{ margin: 0 }}>
                      {t("no_members")}
                    </p>
                  </div>
                ) : (
                  <div className="gd-members">
                    {members.map((m) => (
                      <Link key={m.id} to={m.path} className="tile-card tile-link user-tile">
                        <SeedAvatar seed={`user:${m.username}`} size={42} />
                        <div>
                          <strong>{m.username}</strong>
                          <div className="small-text">
                            {(board.find((r) => r.username === m.username)?.points ?? 0)} {t("points")}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </section>

          {assignOpen ? (
            <AssignLabsModal
              title={`${t("assign_labs")} · ${group.name}`}
              challenges={allChallenges}
              onClose={() => setAssignOpen(false)}
              onSave={(draft) => void onCreateAssignment(draft)}
              busy={busy}
            />
          ) : null}
        </>
      )}
    </Shell>
  );
}
