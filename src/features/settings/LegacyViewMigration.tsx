import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { useMemo, useState } from "react";
import { itemMatchesSavedView, type LibraryItem, type LibrarySavedView } from "@/src/domain/inspiration";
import { inspirationRepository } from "@/src/db/repository";
import { Button } from "@/src/components/ui/Button";
import { Checkbox, CheckboxField, CheckboxGroup } from "@/src/components/ui/Checkbox";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import { useToast } from "@/src/components/ui/Toast";
import { scopeLabels } from "@/src/search/searchQuery";
import { SettingsCard, SettingsHeader, SettingsRow } from "@/src/components/settings/SettingsPrimitives";
import { t, tf } from "@/src/i18n/ui";

export function LegacyViewMigration({ views, items }: { views: LibrarySavedView[]; items: LibraryItem[] }) {
  const { showToast } = useToast();
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [skipId, setSkipId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const matches = useMemo(() => new Map(views.map((view) => [view.id, items.filter((item) => itemMatchesSavedView(item, view))])), [items, views]);
  const selectionFor = (viewId: string) => selected[viewId] ?? matches.get(viewId)?.map((item) => item.id) ?? [];

  const save = async (view: LibrarySavedView) => {
    setBusyId(view.id);
    try {
      await inspirationRepository.migrateSavedViewToCollection(view.id, selectionFor(view.id));
      showToast(tf("已存为灵感集“{name}”", { name: view.name }), { tone: "success" });
    } catch (cause) {
      showToast(cause instanceof Error ? t(cause.message) : t("未能保存灵感集，请重试。"), { tone: "danger" });
    } finally {
      setBusyId(null);
    }
  };

  const skip = async () => {
    if (!skipId) return;
    const view = views.find((candidate) => candidate.id === skipId);
    await inspirationRepository.deleteSavedView(skipId);
    showToast(view ? tf("已跳过快捷视图“{name}”", { name: view.name }) : t("已跳过快捷视图"), { tone: "info" });
  };

  return (
    <div className="settings-form">
      <SettingsHeader title={t("迁移快捷视图", "settingsNav")} description={t("将当前匹配的收藏项存为灵感集，之后需手动增减。跳过会移除旧视图，保留收藏项。")} />
      <section className="settings-form-section">
        {views.map((view) => {
          const matched = matches.get(view.id) ?? [];
          const chosen = selectionFor(view.id);
          return (
            <SettingsCard key={view.id}>
              <SettingsRow title={view.name} description={tf("{scope} · 当前匹配 {count} 个收藏项", { scope: t(scopeLabels[view.scope]), count: matched.length })} control={<div className="legacy-view-actions"><Button variant="primary" isDisabled={busyId === view.id} onPress={() => void save(view)}>{t("存为灵感集")}</Button><Button variant="ghost" isDisabled={busyId === view.id} onPress={() => setSkipId(view.id)}>{t("跳过")}</Button></div>} />
              {view.tags.length ? <p className="legacy-view-tags">{view.tags.join(" · ")}</p> : null}
              {matched.length ? (
                <ScrollArea orientation="vertical" className="legacy-view-items"><CheckboxGroup label={t("选择要放入灵感集的收藏")} value={chosen} onChange={(values) => setSelected((current) => ({ ...current, [view.id]: values }))}>
                  <div className="checkbox-group-options">
                    {matched.map((item) => <CheckboxField key={item.id} value={item.id}><Checkbox>{item.title}</Checkbox></CheckboxField>)}
                  </div>
                </CheckboxGroup></ScrollArea>
              ) : <p className="legacy-view-empty">{t("当前没有匹配的收藏项。仍可存成空的灵感集，或跳过这条记录。")}</p>}
            </SettingsCard>
          );
        })}
      </section>
      <ConfirmDialog isOpen={Boolean(skipId)} title={t("跳过这条快捷视图？")} description={t("跳过后不能再从这个快捷视图恢复筛选条件。收藏项会保留。")} confirmLabel={t("跳过")} onConfirm={skip} onClose={() => setSkipId(null)} />
    </div>
  );
}
