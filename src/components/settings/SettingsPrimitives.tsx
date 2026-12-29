import type { ReactNode } from "react";

export function SettingsHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <>
    <header className="settings-page-header"><div><h1>{title}</h1></div>{action}</header>
    {description && <p className="settings-intro">{description}</p>}
  </>;
}

export function SettingsSectionHeading({ title, description }: { title: string; description?: string }) {
  return <div className="settings-section-heading"><h2>{title}</h2>{description ? <p>{description}</p> : null}</div>;
}

export function SettingsCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`settings-card ${className}`.trim()}>{children}</div>;
}

export function SettingsRow({ title, description, control, children, align = "center" }: { align?: "center" | "first-control"; title: string; description?: ReactNode; control?: ReactNode; children?: ReactNode }) {
  return <div className="settings-card-row" data-align={align}>
    <div className="settings-card-row-copy"><strong>{title}</strong>{description ? <span>{description}</span> : null}</div>
    {control ? <div className="settings-card-row-control">{control}</div> : null}
    {children ? <div className="settings-card-row-detail">{children}</div> : null}
  </div>;
}

