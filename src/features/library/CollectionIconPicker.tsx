import { useState, type RefObject, type KeyboardEvent } from "react";
import { Button } from "@/src/components/ui/Button";
import { AnchoredPopover } from "@/src/components/ui/Menu";
import { Dialog } from "@/src/components/ui/Modal";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { Tab, TabList, TabPanel, Tabs } from "@/src/components/ui/Tabs";
import { Tooltip } from "@/src/components/ui/Tooltip";
import { collectionIcons, type CollectionIconName } from "@/src/domain/inspiration";
import { t } from "@/src/i18n/ui";
import { CollectionIcon, iconCategories, iconOptions } from "./CollectionIcon";

interface PickerProps {
  anchor: RefObject<HTMLElement | null>;
  initial?: CollectionIconName;
  onCancel: () => void;
  onConfirm: (icon?: CollectionIconName) => void;
}

export function CollectionIconPicker({ anchor, initial, onCancel, onConfirm }: PickerProps) {
  const [choice, setChoice] = useState(initial);
  const [cursor, setCursor] = useState(initial);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const term = query.trim().toLowerCase();
  const visible = collectionIcons.filter(name => {
    const { label, group } = iconOptions[name];
    return (category === "全部" || category === group) &&
      [name, name.replaceAll("-", " "), label, t(label)].some(text => text.toLowerCase().includes(term));
  });

  const focusName = cursor && visible.includes(cursor) ? cursor : visible[0];
  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
    const current = buttons.indexOf(event.target as HTMLButtonElement);
    if (current < 0) return;
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -6, ArrowDown: 6 };
    const step = offsets[event.key];
    if (step === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    buttons[current + step]?.focus();
  }

  return (
    <AnchoredPopover className="collection-icon-picker" triggerRef={anchor} isOpen
      placement="right" containerPadding={12} onOpenChange={open => { if (!open) onCancel(); }}>
      <Dialog className="form-dialog" aria-label={t("更换图标")}>
        <header>
          <CompactSearchField autoFocus value={query} onChange={value => {
            setQuery(value);
            if (value) setCategory("全部");
          }} placeholder={t("搜索图标")} aria-label={t("搜索图标")} />
          <Button size="sm" variant="ghost" aria-label={t("恢复默认图标")} aria-pressed={!choice}
            onPress={() => { setChoice(undefined); setCursor(undefined); setQuery(""); setCategory("全部"); }}>
            {t("恢复默认", "iconPicker")}
          </Button>
        </header>
        <Tabs selectedKey={category} onSelectionChange={key => { setCategory(String(key)); setQuery(""); }}>
          <TabList aria-label={t("图标分类")}>
            {iconCategories.map(group => <Tab key={group} id={group}>{t(group, "iconCategory")}</Tab>)}
          </TabList>
          {iconCategories.map(group => (
            <TabPanel key={group} id={group}>
              <ScrollArea orientation="vertical" viewportProps={{ className: "icon-picker-grid", onKeyDownCapture: moveFocus }}>
                {visible.map(name => (
                  <Tooltip key={name} content={t(iconOptions[name].label)}>
                    <Button size="icon" variant="ghost" aria-label={t(iconOptions[name].label)}
                      excludeFromTabOrder={focusName !== name} onFocus={() => setCursor(name)}
                      aria-pressed={choice === name} onPress={() => { setCursor(name); setChoice(name); }}>
                      <CollectionIcon name={name} size={36} />
                    </Button>
                  </Tooltip>
                ))}
                {!visible.length && <p role="status">{t("未找到图标")}</p>}
              </ScrollArea>
            </TabPanel>
          ))}
        </Tabs>
        <footer className="form-dialog-footer">
          <Button onPress={onCancel}>{t("取消")}</Button>
          <Button variant="primary" raisedVariant="raisedPrimary" onPress={() => onConfirm(choice)}>{t("确认")}</Button>
        </footer>
      </Dialog>
    </AnchoredPopover>
  );
}
