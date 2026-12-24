import type { ComponentType, ReactNode } from "react";

/** Empty list or page: framed icon, a short line, an optional hint and action. */
export function EmptyState({
  icon: Icon,
  title,
  hint,
  action,
  fill = false,
}: {
  icon: ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean }>;
  title: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  fill?: boolean;
}) {
  return (
    <section className={`card${fill ? " panel-fill" : ""}`}>
      <div className="tab-empty">
        <Icon size={24} className="tab-empty-icon" aria-hidden />
        <p className="empty-title">{title}</p>
        {hint ? <p className="empty-hint">{hint}</p> : null}
        {action ? <div className="empty-action">{action}</div> : null}
      </div>
    </section>
  );
}
