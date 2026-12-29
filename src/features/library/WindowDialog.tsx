import { useState } from "react";
import { Checkbox, CheckboxField } from "@/src/components/ui/Checkbox";
import "./window-dialog.css";
import { Field } from "@/src/components/ui/Field";
import { FormCheckbox } from "@/src/components/ui/FormCheckbox";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { Badge } from "@/src/components/ui/Badge";
import { SlidingHighlight } from "@/src/components/ui/SlidingHighlight";
import { FolderIcon, GlobeIcon } from "@/src/components/ui/icons";
import { Dialog, FormDialogHeader, FormDialogFooter, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { useToast } from "@/src/components/ui/Toast";
import { t, tf } from "@/src/i18n/ui";
import { saveWindow } from "../import/importSavedUrls";
import { parsePastedUrls } from "./ImportDialog";
import type { previewTabs } from "@/src/lib/windowTabs";
import type { InspirationCollection } from "@/src/domain/inspiration";

function TabIcon({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  return src && !failed && /^(https?:|data:image)/.test(src) ? (
    <img
      src={src}
      alt=""
      loading="lazy"
      width={16}
      height={16}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <GlobeIcon size={16} aria-hidden="true" focusable="false" trigger="none" />
  );
}

export function WindowDialog({
  rows,
  collections,
  initial,
  close,
}: {
  rows: ReturnType<typeof previewTabs> | null;
  collections: InspirationCollection[];
  initial?: string;
  close: () => void;
}) {
  const [target, setTarget] = useState(initial ?? "");
  const [paste, setPaste] = useState("");
  const [enrich, setEnrich] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [excluded, setExcluded] = useState(new Set<number>());
  const available = rows?.filter((r) => !r.duplicate) ?? [];
  const selected = available.filter((r) => !excluded.has(r.tab.order));
  const allSelected = selected.length === available.length;
  const { showToast } = useToast();
  async function submit() {
    const parsed = parsePastedUrls(paste);
    if (!rows?.length && parsed.error) return setError(parsed.error);
    setBusy(true);
    try {
      const result = await saveWindow(
        rows?.length ? selected : parsed.urls.map((url) => ({ url })),
        enrich,
        target || undefined,
      );
      showToast(tf("新增 {added}，已有 {existing}，失败 {failed}", result), {
        tone: result.failed ? "warning" : "success",
      });
      close();
    } catch {
      setError(t("未能写入本地收藏库，请重试。"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <ModalOverlay
      className="detail-overlay"
      isOpen
      isDismissable={!busy}
      onOpenChange={(open) => !open && !busy && close()}
    >
      <Modal className="form-modal window-tabs-modal">
        <Dialog className="form-dialog">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <FormDialogHeader
              icon="globe"
              title={t("添加当前窗口标签页")}
              description={t(
                rows?.length
                  ? "选择灵感集可保存分组和顺序。原标签页会保持打开。"
                  : "未读取到网页，请每行粘贴一个网址。",
              )}
              onClose={close}
              closeLabel={t("关闭")}
              isDisabled={busy}
            />
            <div className="window-tabs-target">
              {!!rows?.length && (
                <CheckboxField
                  isSelected={allSelected}
                  isIndeterminate={selected.length > 0 && !allSelected}
                  isDisabled={busy || !available.length}
                  onChange={() => setExcluded(new Set(allSelected ? available.map((r) => r.tab.order) : []))}
                >
                  <Checkbox>{t("全选")}</Checkbox>
                </CheckboxField>
              )}
              {!!rows?.length && <span aria-live="polite">{tf("已选择 {count} 项", { count: selected.length })}</span>}
              <SelectMenu
                label={t("灵感集")}
                isDisabled={busy}
                value={target}
                options={[
                  { value: "", label: t("仅保存到灵感库") },
                  ...collections.map((c) => ({ label: c.name, value: c.id })),
                ]}
                onChange={setTarget}
              />
            </div>
            {rows?.length ? (
              <ScrollArea orientation="vertical" viewportProps={{ className: "window-tabs-list" }}>
                <SlidingHighlight selector=".window-tab-row" />
                {rows.map((r) => {
                  const order = r.tab.order;
                  const detail = [r.host, r.tab.group?.title, r.existing && t("已收藏"), r.duplicate && t("本批重复")]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <CheckboxField
                      key={order}
                      isDisabled={busy || r.duplicate}
                      isSelected={!r.duplicate && !excluded.has(order)}
                      onChange={(checked) =>
                        setExcluded((prev) => {
                          const next = new Set(prev);
                          if (checked) next.delete(order);
                          else next.add(order);
                          return next;
                        })
                      }
                    >
                      <Checkbox className="window-tab-row" aria-label={r.title + " · " + detail}>
                        <span className="window-tab-copy">
                          <span className="window-tab-title">
                            <TabIcon src={r.icon} />
                            <span title={r.title}>{r.title}</span>
                          </span>
                          <span className="window-tab-detail">
                            <span title={r.host}>{r.host}</span>
                            {r.tab.group?.title && (
                              <span title={r.tab.group.title}>
                                <FolderIcon size={13} aria-hidden="true" />
                                {r.tab.group.title}
                              </span>
                            )}
                          </span>
                        </span>
                        {r.duplicate || r.existing ? (
                          <Badge size="sm" variant={r.duplicate ? "neutral" : "accent"}>
                            {t(r.duplicate ? "本批重复" : "已收藏")}
                          </Badge>
                        ) : null}
                      </Checkbox>
                    </CheckboxField>
                  );
                })}
              </ScrollArea>
            ) : (
              <Field
                className="window-tabs-paste"
                label={t("链接列表")}
                multiline
                rows={6}
                value={paste}
                onChange={setPaste}
              />
            )}
            <div className="window-tabs-options">
              <FormCheckbox
                label={t("补全网站信息")}
                description={t("添加时临时读取相关网站的标题、描述、favicon 和公开封面；完成后立即撤销访问权限。")}
                isSelected={enrich}
                onChange={setEnrich}
              />
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
            </div>
            <FormDialogFooter
              onCancel={close}
              isPending={busy}
              isSubmitDisabled={!!rows?.length && !selected.length}
              submitLabel={t(busy ? "正在添加…" : "添加到收藏库")}
            />
          </form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
