import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  icon: ReactNode;
  detail?: ReactNode;
  actions?: ReactNode;
  heading?: "h1" | "h2";
}

export function EmptyStateIcon({ children }: { children: ReactNode }) {
  return <div className="empty-mark" aria-hidden="true">{children}</div>;
}

export function EmptyState({ title, description, icon, detail, actions, heading: Heading = "h2" }: EmptyStateProps) {
  return <section className="empty-state" aria-label={title}>
    <EmptyStateIcon>{icon}</EmptyStateIcon>
    <Heading>{title}</Heading>
    <p>{description}</p>
    {detail ? <div className="empty-state-detail">{detail}</div> : null}
    {actions ? <div className="empty-state-actions">{actions}</div> : null}
  </section>;
}
