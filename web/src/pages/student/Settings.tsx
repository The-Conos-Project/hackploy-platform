import { useState, type FormEvent } from "react";
import { errorText } from "@/lib/errorText";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { CoverBanner, SeedAvatar } from "@/components/CoverBanner";
import { LangSwitch } from "@/components/LangSwitch";
import { useI18n } from "@/i18n";
import { Shell } from "@/components/Shell";

export function StudentSettingsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);

  const onSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.changePassword(current, next);
      setCurrent("");
      setNext("");
      toast.success(t("password_changed"));
    } catch (cause) {
      toast.error(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell role="student">
      <div className="settings-page">
        <div className="page-head">
          <div>
            <h1 style={{ margin: 0 }}>{t("nav_settings")}</h1>
            <p className="muted" style={{ margin: "6px 0 0" }}>
              {t("student_settings_body")}
            </p>
          </div>
        </div>

        <div className="settings-grid">
          <section className="card settings-account">
            <CoverBanner seed={`user:${user?.username ?? ""}`} height={84} />
            <div className="settings-account-body">
              <div className="settings-account-avatar">
                <SeedAvatar seed={`user:${user?.username ?? ""}`} size={64} />
              </div>
              <strong className="settings-account-name">{user?.username}</strong>
              <span className="small-text">{t("role_student")}</span>
              <Link to={`/u/${user?.username ?? ""}`} className="settings-account-link">
                {t("nav_profile")} <ChevronRight size={14} />
              </Link>
              <div className="settings-pref">
                <span className="small-text">{t("language")}</span>
                <LangSwitch />
              </div>
            </div>
          </section>

          <section className="card settings-card">
            <div className="section-label">{t("nav_password")}</div>
            <p className="muted" style={{ marginTop: 6 }}>{t("password_body")}</p>
            <form onSubmit={(e) => void onSavePassword(e)} className="settings-form">
              <label className="small-text">{t("current_password")}</label>
              <input
                type="password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                required
                autoComplete="current-password"
              />
              <label className="small-text">{t("new_password")}</label>
              <input
                type="password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                required
                minLength={6}
                autoComplete="new-password"
              />
              <button type="submit" disabled={busy}>
                {busy ? t("loading") : t("save")}
              </button>
            </form>
          </section>
        </div>
      </div>
    </Shell>
  );
}
