import { useGeneralPreferences } from "@/src/lib/generalPreferences";
import { useState } from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { Button } from "@/src/components/ui/Button";
import { ChevronDownIcon } from "@/src/components/ui/icons";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import { t } from "@/src/i18n/ui";
import type { ReactNode } from "react";

export function SettingsLoadMore({ onLoad }: { onLoad: () => void }) {
  return (
    <div className="settings-load-more">
      <Button variant="ghost" size="sm" onPress={(event) => {
        const footer = event.target.parentElement;
        const last = footer?.previousElementSibling;
        onLoad();
        if (event.pointerType === "keyboard" || event.pointerType === "virtual") {
          requestAnimationFrame(() => {
            const next = last?.nextElementSibling;
            if (!next || next === footer) return;
            const target = next.querySelector<HTMLElement>('input[type="checkbox"]') ?? next;
            if (target instanceof HTMLElement) target.focus({ preventScroll: true });
            next.scrollIntoView({ block: "nearest" });
          });
        }
      }}>
        {t("加载更多")}
        <ChevronDownIcon size={16} aria-hidden="true" />
      </Button>
    </div>
  );
}

export function SettingsHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <>
      <header className="settings-page-header">
        <div>
          <h1>{title}</h1>
        </div>
        {action}
      </header>
      {description && <p className="settings-intro">{description}</p>}
    </>
  );
}

export function SettingsSectionHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div className="settings-section-heading">
      <h2>{title}</h2>
      {description ? <p>{description}</p> : null}
    </div>
  );
}

export function SettingsCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`settings-card ${className}`.trim()}>{children}</div>;
}

export function SettingsRow({
  title,
  description,
  control,
  children,
  align = "center",
}: {
  align?: "center" | "first-control";
  title: string;
  description?: ReactNode;
  control?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="settings-card-row" data-align={align}>
      <div className="settings-card-row-copy">
        <strong>{title}</strong>
        {description ? <span>{description}</span> : null}
      </div>
      {control ? <div className="settings-card-row-control">{control}</div> : null}
      {children ? <div className="settings-card-row-detail">{children}</div> : null}
    </div>
  );
}

// Keep dependent controls inside one card item, outside the parent's clickable area.
export function SettingsGroup({ label, parent, children }: { label: string; parent: ReactNode; children?: ReactNode }) {
  return (
    <div className="settings-group">
      {parent}
      <SettingsReveal>
        {children && (
          <div className="settings-group-options" role="group" aria-label={label}>
            {children}
          </div>
        )}
      </SettingsReveal>
    </div>
  );
}

function RevealPanel({ children }: { children: ReactNode }) {
  const present = useIsPresent();
  return (
    <motion.div
      className="settings-reveal"
      inert={!present}
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{
        duration: present ? 0.22 : 0.17,
        ease: [0.25, 0.8, 0.25, 1],
        opacity: { duration: present ? 0.16 : 0.12 },
      }}
    >
      {children}
    </motion.div>
  );
}

export function SettingsReveal({ children }: { children: ReactNode }) {
  const systemReduced = useReducedMotion();
  const reduced = useGeneralPreferences().motion === "reduce" || systemReduced;
  return reduced ? (
    children ? (
      <div className="settings-reveal">{children}</div>
    ) : null
  ) : (
    <AnimatePresence initial={false}>{children && <RevealPanel key="options">{children}</RevealPanel>}</AnimatePresence>
  );
}

export function SettingsDisclosure({
  title,
  description,
  children,
  action,
  expanded,
  onExpandedChange,
}: {
  title: string;
  description?: string;
  expanded?: boolean;
  onExpandedChange?: (open: boolean) => void;
  children: ReactNode;
  action?: string;
}) {
  const [internal, setInternal] = useState(false);
  const open = expanded ?? internal;
  const setOpen = onExpandedChange ?? setInternal;
  return (
    <SettingsGroup
      label={title}
      parent={
        <SettingsRow
          title={title}
          description={description}
          control={
            <Button variant="muted" size="sm" aria-expanded={open} onPress={() => setOpen(!open)}>
              {open ? t("收起") : (action ?? t("展开"))}
              <span className="settings-chevron" data-open={open} aria-hidden="true">
                <ChevronDownIcon size={16} aria-hidden="true" focusable="false" trigger="none" />
              </span>
            </Button>
          }
        />
      }
    >
      {open && children}
    </SettingsGroup>
  );
}

export function SettingsListHeader({
  title,
  description,
  query,
  onSearch,
  placeholder,
  children,
}: {
  title: string;
  description: string;
  query: string;
  onSearch: (value: string) => void;
  placeholder: string;
  children?: ReactNode;
}) {
  return (
    <div className="settings-section-heading-row settings-list-heading">
      <SettingsSectionHeading title={title} description={description} />
      <div className="settings-section-heading-action">
        <CompactSearchField aria-label={placeholder} placeholder={placeholder} value={query} onChange={onSearch} />
        {children}
      </div>
    </div>
  );
}

export function SettingsActions({
  children,
  onPreview,
  disabled,
}: {
  children: ReactNode;
  onPreview: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="settings-actions">
      <Button variant="muted" size="sm" isDisabled={disabled} onPress={onPreview}>
        {t("预览示例")}
      </Button>
      {children}
    </div>
  );
}
