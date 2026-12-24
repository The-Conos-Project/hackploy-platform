import { Link } from "react-router-dom";
import { ChevronRight, Layers, Terminal, Users } from "lucide-react";
import { useI18n } from "@/i18n";
import { BrandMark } from "@/components/BrandMark";
import { LangSwitch } from "@/components/LangSwitch";
import { CubeHeroStage } from "@/components/CubeHero";

export function LandingPage() {
  const { t } = useI18n();

  const steps = [
    { title: t("landing_step1_title"), body: t("landing_step1_body") },
    { title: t("landing_step2_title"), body: t("landing_step2_body") },
    { title: t("landing_step3_title"), body: t("landing_step3_body") },
  ];
  const features = [
    { icon: <Layers size={18} />, title: t("feature_isolated"), body: t("feature_isolated_body") },
    { icon: <Users size={18} />, title: t("feature_classes"), body: t("feature_classes_body") },
    { icon: <Terminal size={18} />, title: t("feature_docker"), body: t("feature_docker_body") },
  ];

  return (
    <div className="landing">
      <header className="landing-topbar">
        <div className="landing-topbar-inner">
          <nav className="landing-nav font-mono" aria-label="sections">
            <a href="#steps">./{t("landing_nav_steps")}</a>
            <a href="#platform">./{t("landing_features_label")}</a>
          </nav>
          <BrandMark />
          <div className="landing-actions">
            <LangSwitch />
            <Link to="/sign-in" className="landing-signin">
              {t("sign_in")}
            </Link>
            <Link to="/sign-up">
              <button type="button" className="btn-compact">
                {t("get_started")} <ChevronRight size={14} />
              </button>
            </Link>
          </div>
        </div>
      </header>

      <section className="landing-hero">
        <CubeHeroStage word="Hackploy" variant="hackploy" />
        <div className="landing-hero-copy">
          <div className="section-label">// {t("landing_label")}</div>
          <p>{t("landing_body")}</p>
          <div className="landing-actions">
            <Link to="/sign-up">
              <button type="button">
                {t("get_started")} <ChevronRight size={15} />
              </button>
            </Link>
            <Link to="/sign-in">
              <button type="button" className="secondary">
                {t("sign_in")}
              </button>
            </Link>
          </div>
        </div>
      </section>

      <section className="landing-section" id="steps">
        <div className="section-label">[01] // {t("landing_steps_label")}</div>
        <h2>{t("landing_steps_title")}</h2>
        <div className="landing-steps">
          {steps.map((s, i) => (
            <div key={s.title} className="landing-step corner-card">
              <span className="landing-step-n">{String(i + 1).padStart(2, "0")}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section" id="platform">
        <div className="section-label">[02] // {t("landing_features_label")}</div>
        <div className="landing-features">
          {features.map((f) => (
            <div key={f.title} className="landing-feature">
              <span className="landing-feature-icon">{f.icon}</span>
              <div>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className="footer landing-footer">
        <BrandMark />
      </footer>
    </div>
  );
}
