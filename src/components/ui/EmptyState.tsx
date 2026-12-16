import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  icon: ReactNode;
  detail?: ReactNode;
  actions?: ReactNode;
  heading?: "h1" | "h2";
}

export function EmptyState({ title, description, icon, detail, actions, heading: Heading = "h2" }: EmptyStateProps) {
  return <section className="empty-state" aria-label={title}>
    <div className="empty-mark" aria-hidden="true">{icon}</div>
    <Heading>{title}</Heading>
    <p>{description}</p>
    {detail ? <div className="empty-state-detail">{detail}</div> : null}
    {actions ? <div className="empty-state-actions">{actions}</div> : null}
  </section>;
}
