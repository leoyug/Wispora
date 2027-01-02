import { useLayoutEffect, useRef, useState } from "react";
import { SettingsCard, SettingsDisclosure, SettingsReveal, SettingsRow, SettingsSectionHeading } from "@/src/components/settings/SettingsPrimitives";
import { Button } from "@/src/components/ui/Button";
import { SlidingHighlight } from "@/src/components/ui/SlidingHighlight";
import { Switch } from "@/src/components/ui/Switch";
import { localFontNames, type LocalFace } from "@/src/lib/fontFamilyName";
import { Field } from "@/src/components/ui/Field";
import { Menu, MenuContent, MenuItem } from "@/src/components/ui/Menu";
import { MoreIcon, PencilIcon, TrashIcon } from "@/src/components/ui/icons";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import "./readerFonts.css";
import { useToast } from "@/src/components/ui/Toast";
import { useGeneralPreferences, saveGeneral } from "@/src/lib/generalPreferences";
import {
  displayFontName,
  updateLocalNames,
  importFont,
  installedFonts,
  removeFont,
  renameFont,
  setFontEnabled,
  useFontLoad,
  fontIdentity,
  useImportedFonts,
  type ReaderFont,
} from "@/src/lib/readerFonts";
import { t } from "@/src/i18n/ui";

function FontRow({ font, onRemoved }: { font: ReaderFont; onRemoved: () => void }) {
  const title = displayFontName(font);
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(title);
  const actions = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useLayoutEffect(() => {
    if (wasEditing.current && !edit) actions.current?.focus();
    wasEditing.current = edit;
  }, [edit]);
  const { family, failed } = useFontLoad(font);
  const enabled = font.enabled !== false;
  const prefs = useGeneralPreferences();
  const { showToast } = useToast();
  const fail = () => showToast(t("操作失败，请重试"), { tone: "danger" });
  async function remove() {
    const key = font.language;
    const current = prefs.reading[key];
    if (current.font === font.id)
      await saveGeneral({ ...prefs, reading: { ...prefs.reading, [key]: { ...current, font: "auto" } } });
    await removeFont(font.id);
    onRemoved();
    showToast(t("已移除字体"), { tone: "success" });
  }
  return (
    <div className="reading-font-row" data-enabled={enabled}>
      {edit ? (
        <div
          className="reading-font-rename"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              event.preventDefault();
              setEdit(false);
            }
            if (event.key === "Enter" && event.target instanceof HTMLInputElement && !event.nativeEvent.isComposing && name.trim())
              void renameFont(font.id, name)
                .then(() => setEdit(false))
                .catch(fail);
          }}
        >
          <Field autoFocus hideLabel label={t("显示名称")} value={name} onChange={setName} />
          <Button
            size="sm"
            isDisabled={!name.trim()}
            onPress={() =>
              void renameFont(font.id, name)
                .then(() => setEdit(false))
                .catch(fail)
            }
          >
            {t("保存")}
          </Button>
          <Button size="sm" variant="ghost" onPress={() => setEdit(false)}>
            {t("取消")}
          </Button>
        </div>
      ) : (
        <>
          <div className="reading-font-name">
            {title}
            <small>{font.postscriptName || "—"}</small>
          </div>
          <div className="reading-font-sample" style={{ fontFamily: family }}>
            <div lang="zh-CN">暮色落在书页上，窗外亮起了灯。</div>
            <div lang="en">At dusk, the windows fill with light.</div>
            {failed && <small>{t("字体不可用，已使用系统字体")}</small>}
          </div>
          <div className="reading-font-controls">
            <Switch
              controlOnly
              label={title + " · " + t("在字体菜单中显示")}
              isSelected={enabled}
              onChange={(value) => void setFontEnabled(font.id, value).then(() => {
                showToast(t(value ? "已在字体菜单中显示" : "已从字体菜单隐藏，当前阅读字体不变"), { tone: "info" });
              }).catch(fail)}
            />
            <Menu>
              <Button ref={actions} size="icon" variant="ghost" aria-label={title + " · " + t("更多操作")}>
                <MoreIcon size={16} />
              </Button>
              <MenuContent aria-label={title}>
                <MenuItem
                  onAction={() => {
                    setName(title);
                    setEdit(true);
                  }}
                >
                  <PencilIcon size={16} />
                  {t("重命名")}
                </MenuItem>
                <MenuItem danger onAction={() => void remove().catch(fail)}>
                  <TrashIcon size={16} />
                  {t("移除字体")}
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        </>
      )}
    </div>
  );
}

export function ReaderFonts() {
  const fonts = useImportedFonts();
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [expanded, expand] = useState(() => location.hash === "#settings/reading-fonts");
  const [adding, add] = useState(false);
  const [busy, setBusy] = useState(false);
  const localNames = useRef(new Map<string, string>());
  const [local, list] = useState<string[]>([]);
  const { showToast } = useToast();
  const section = useRef<HTMLElement>(null);
  const [removed, setRemoved] = useState<{ id: string; index: number }>();
  useLayoutEffect(() => {
    // Wait for the live query to remove the row before choosing its successor.
    if (!removed || fonts.some((font) => font.id === removed.id)) return;
    const actions = section.current?.querySelectorAll<HTMLButtonElement>(".reading-font-controls button[aria-haspopup]");
    (actions?.[Math.min(removed.index, actions.length - 1)] ?? trigger.current)?.focus();
    setRemoved(undefined);
  }, [fonts, removed]);
  const [queryText, search] = useState("");
  const [known] = useState(() => [...installedFonts("zh"), ...installedFonts("en")]);
  const identities = new Set(fonts.map((font) => font.identity));
  const added = new Set(fonts.map((font) => font.family));
  for (const [family, ps] of localNames.current) {
    if (ps && fonts.some((font) => font.postscriptName === ps)) added.add(family);
  }
  const matches = (local.length ? local : known.map((f) => f.family)).filter(
    (name) => name.toLowerCase().includes(queryText.trim().toLowerCase()) && !added.has(name) &&
      !identities.has(fontIdentity(name, "zh")) && !identities.has(fontIdentity(name, "en")),
  );
  useLayoutEffect(() => {
    if (location.hash !== "#settings/reading-fonts" && !adding && !expanded) return;
    const frame = requestAnimationFrame(() => section.current?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [adding, expanded, fonts.length]);
  async function load() {
    setBusy(true);
    const query = (window as Window & { queryLocalFonts?: () => Promise<LocalFace[]> }).queryLocalFonts;
    try {
      if (!query) throw Error();
      const families = await query.call(window);
      localNames.current = localFontNames(families);
      await updateLocalNames(localNames.current);
      list([...localNames.current.keys()].sort());
    } catch {
      list([...installedFonts("zh"), ...installedFonts("en")].map((f) => f.family));
      showToast(t("无法读取完整字体列表，仍可选择字体文件。"), { tone: "warning" });
    } finally {
      setBusy(false);
    }
  }
  async function save(source: File | string) {
    setBusy(true);
    try {
      await importFont(source, typeof source === "string" ? localNames.current.get(source) : undefined);
      trigger.current?.focus({ preventScroll: true });
      expand(true);
      add(false);
      list([]);
    } catch (error) {
      const code = (error as Error).name;
      showToast(
        code === "ConstraintError"
          ? t("已导入该字体")
          : code === "QuotaExceededError"
            ? t("空间不足，请释放空间后重试。")
            : t("无法导入，请选择有效的字体文件。"),
        { tone: code === "ConstraintError" ? "warning" : "danger" },
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="settings-form-section reading-font-section"
      ref={section}
      onKeyDown={(event) => {
        if (adding && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          trigger.current?.focus({ preventScroll: true });
          add(false);
        }
      }}
    >
      <SettingsSectionHeading title={t("阅读字体")} />
      <SettingsCard className="reading-fonts-card">
        <SettingsRow
          title={t("自定义字体")}
          description={t("中英文文章均可使用，字体仅保存在本机。")}
          control={
            <Button
              size="sm"
              ref={trigger}
              aria-expanded={adding}
              onPress={() => {
                search("");
                add(!adding);
              }}
            >
              {adding ? t("取消") : t("导入字体")}
            </Button>
          }
        />
        <SettingsReveal>
          {adding && (
            <div className="reading-font-choices">
              <div className="reading-font-actions">
                <CompactSearchField
                  autoFocus
                  aria-label={t("搜索字体")}
                  placeholder={t("搜索字体")}
                  value={queryText}
                  onChange={search}
                />
                <Button variant="ghost" size="sm" isDisabled={busy} onPress={() => void load()}>
                  {t("读取本机")}
                </Button>
                <Button variant="ghost" size="sm" isDisabled={busy} onPress={() => input.current?.click()}>
                  {t("选择文件")}
                </Button>
                <input
                  hidden
                  ref={input}
                  type="file"
                  accept=".ttf,.otf,.woff,.woff2"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void save(file);
                    event.target.value = "";
                  }}
                />
              </div>
              <div className="reading-font-list" key={queryText + ":" + local.length}>
                <SlidingHighlight selector=".button" />
                {matches.map((name) => (
                  <Button key={name} variant="ghost" size="sm" isDisabled={busy} onPress={() => void save(name)}>
                    {name}
                  </Button>
                ))}
                {!matches.length && <div role="status">{t("没有匹配的字体")}</div>}
              </div>
            </div>
          )}
        </SettingsReveal>
        {!!fonts.length && (
          <SettingsDisclosure
            title={t("已添加字体") + " · " + fonts.filter((font) => font.enabled !== false).length + "/" + fonts.length + " " + t("已启用")}
            expanded={expanded}
            onExpandedChange={expand}
          >
            {fonts.map((font, index) => (
              <FontRow key={font.id} font={font} onRemoved={() => setRemoved({ id: font.id, index })} />
            ))}
          </SettingsDisclosure>
        )}
      </SettingsCard>
    </section>
  );
}
