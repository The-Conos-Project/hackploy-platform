import { useEffect, useState, type FormEvent } from "react";
import { errorText } from "@/lib/errorText";
import { toastLoadError } from "@/lib/loadError";
import { useNavigate } from "react-router-dom";
import { Swords } from "lucide-react";
import { toast } from "sonner";
import { api, type Competition } from "@/lib/api";
import { useI18n } from "@/i18n";
import { CompetitionTile } from "@/components/CompetitionTile";
import { Shell } from "@/components/Shell";

export function StudentCompetitionsPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [list, setList] = useState<Competition[]>([]);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api
      .listCompetitions()
      .then((res) => setList(res.competitions ?? []))
      .catch((cause) => toastLoadError(cause, t))
      .finally(() => setLoading(false));
  }, []);

  const onJoin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const c = await api.joinCompetition(code.trim());
      toast.success(t("joined_competition"));
      navigate(`/competitions/${c.id}`);
    } catch (cause) {
      toast.error(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell role="student">
      <div className="page-head">
        <div>
          <h1 style={{ margin: 0 }}>{t("nav_competitions")}</h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            {t("competitions_blurb")}
          </p>
        </div>
        <form onSubmit={(e) => void onJoin(e)} className="inline-field head-join">
          <input
            className="font-mono"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t("competition_code")}
            required
          />
          <button type="submit" className="btn-compact" disabled={busy}>
            {t("join")}
          </button>
        </form>
      </div>

      {loading ? (
        <p className="muted">{t("loading")}</p>
      ) : list.length === 0 ? (
        <section className="card panel-fill">
          <div className="tab-empty">
            <Swords size={28} className="tab-empty-icon" />
            <p className="muted" style={{ margin: 0 }}>
              {t("no_competitions")}
            </p>
          </div>
        </section>
      ) : (
        <div className="tile-panel panel-fill">
          <div className="tile-grid">
            {list.map((c) => (
              <CompetitionTile key={c.id} comp={c} to={`/competitions/${c.id}`} />
            ))}
          </div>
        </div>
      )}
    </Shell>
  );
}
