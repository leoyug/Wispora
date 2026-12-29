import { SettingsCard, SettingsHeader, SettingsSectionHeading } from "@/src/components/settings/SettingsPrimitives";
import { Badge } from "@/src/components/ui/Badge";
import { Disclosure, DisclosureGroup, DisclosurePanel, DisclosureTrigger } from "@/src/components/ui/DisclosureGroup";
import { t } from "@/src/i18n/ui";
import { productVersion } from "@/src/lib/extensionVersion";
import { visibleReleases } from "./releases";
import "./changelog.css";

export function ChangelogSettings() {
  return <div className="settings-form">
    <SettingsHeader title={t("更新日志", "settingsNav")} />
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("版本历史")} />
      <SettingsCard>
        <DisclosureGroup allowsMultipleExpanded defaultExpandedKeys={[productVersion]}>
          {visibleReleases.map(({ version, date, changes }) => (
            <Disclosure key={version} id={version}>
              <DisclosureTrigger>
                <span className="release-summary">
                  <strong>{version}</strong>
                  <time dateTime={date}>{date}</time>
                  {version === productVersion && <Badge variant="neutral" size="sm">{t("当前版本")}</Badge>}
                </span>
              </DisclosureTrigger>
              <DisclosurePanel>
                <ul className="release-changes">
                  {changes.map(({ title, text }) => <li key={title}><strong>{t(title)}</strong>{" "}{t(text)}</li>)}
                </ul>
              </DisclosurePanel>
            </Disclosure>
          ))}
        </DisclosureGroup>
      </SettingsCard>
    </section>
  </div>;
}
