import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Award, Droplets, Flag, Trophy } from "lucide-react";
import { api, type PublicProfile } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { CoverBanner, SeedAvatar } from "@/components/CoverBanner";
import { useI18n } from "@/i18n";
import { Shell } from "@/components/Shell";

export function ProfilePage() {
  const { slug = "" } = useParams();
  const { t } = useI18n();
  const { user } = useAuth();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    void api
      .getProfile(slug)
      .then((p) => {
        setProfile(p);
        setMissing(false);
      })
      .catch(() => setMissing(true));
  }, [slug]);

  const shellRole = user?.role === "admin" ? "admin" : "student";
  const profileRole = profile?.role === "admin" ? "admin" : "student";
  const roleLabel = profileRole === "admin" ? t("role_admin") : t("role_student");

  const body = missing ? (
    <>
      <h1>{t("not_found_title")}</h1>
      <p className="muted">{t("not_found_body")}</p>
      <Link to="/">{t("go_home")}</Link>
    </>
  ) : !profile ? (
    <p className="muted">{t("loading")}</p>
  ) : (
    <div className="pf">
      <section className="pf-head">
        <CoverBanner seed={`user:${profile.username}`} height={190} />
        <div className="pf-id">
          <div className="pf-avatar">
            <SeedAvatar seed={`user:${profile.username}`} size={104} />
          </div>
          <div className="pf-name">
            <div className="profile-name-row">
              <h1 style={{ margin: 0 }}>{profile.username}</h1>
              <span className={`role-pill role-${profileRole}`}>{roleLabel}</span>
            </div>
            <code className="font-mono pf-path">{profile.path || `/u/${profile.username}`}</code>
          </div>
        </div>
      </section>

      <div className="pf-stats">
        <div className="pf-stat">
          <Trophy size={20} />
          <div className="pf-stat-value font-mono">{profile.points ?? 0}</div>
          <div className="small-text">{t("points")}</div>
        </div>
        <div className="pf-stat">
          <Flag size={20} />
          <div className="pf-stat-value font-mono">{profile.solved ?? 0}</div>
          <div className="small-text">{t("challenges_solved")}</div>
        </div>
        <div className="pf-stat">
          <Droplets size={20} />
          <div className="pf-stat-value font-mono">{profile.first_bloods ?? 0}</div>
          <div className="small-text">{t("first_bloods")}</div>
        </div>
        <div className="pf-stat">
          <Award size={20} />
          <div className="pf-stat-value font-mono">{profile.awards?.length ?? 0}</div>
          <div className="small-text">{t("awards")}</div>
        </div>
      </div>

      <section className="card pf-section">
        <div className="section-label">{"// "}{t("awards")}</div>
        {(profile.awards?.length ?? 0) > 0 ? (
          <ul className="pf-awards">
            {profile.awards!.map((a) => (
              <li key={a.id}>
                <Trophy size={16} />
                <span>{a.label || a.kind}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted" style={{ margin: 0 }}>{t("no_awards")}</p>
        )}
      </section>
    </div>
  );

  if (user) {
    return (
      <Shell role={shellRole}>
        <div className="profile-page">{body}</div>
      </Shell>
    );
  }
  return (
    <div className="auth-shell">
      <div className="auth-card">{body}</div>
    </div>
  );
}
