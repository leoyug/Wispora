import { useLayoutEffect, useRef, useState } from "react";
import { SettingsCard, SettingsRow, SettingsSectionHeading } from "@/src/components/settings/SettingsPrimitives";
import { Button } from "@/src/components/ui/Button";
import { Field } from "@/src/components/ui/Field";
import { Menu, MenuContent, MenuItem } from "@/src/components/ui/Menu";
import { MoreIcon, ChevronDownIcon, PencilIcon, TrashIcon } from "@/src/components/ui/icons";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import "./readerFonts.css";
import { useToast } from "@/src/components/ui/Toast";
import { useGeneralPreferences, saveGeneral } from "@/src/lib/generalPreferences";
import {
  importFont,
  installedFonts,
  removeFont,
  renameFont,
  useFontFamily,
  useImportedFonts,
  type ReaderFont,
} from "@/src/lib/readerFonts";
import { t } from "@/src/i18n/ui";

function FontRow({ font }: { font: ReaderFont }) {
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(font.name);
  const family = useFontFamily(font);
  const prefs = useGeneralPreferences();
  const { showToast } = useToast();
  const fail = () => showToast(t("操作失败，请重试"), { tone: "danger" });
  async function remove() {
    const key = font.language;
    const current = prefs.reading[key];
    if (current.font === font.id)
      await saveGeneral({ ...prefs, reading: { ...prefs.reading, [key]: { ...current, font: "auto" } } });
    await removeFont(font.id);
  }
  return (
    <div className="reading-font-row">
      {edit ? (
        <div
          className="reading-font-rename"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              event.preventDefault();
              setEdit(false);
            }
            if (event.key === "Enter" && !event.nativeEvent.isComposing && name.trim())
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
            {font.name}
            <small>
              {font.file
                ? t("字体文件")
                : font.name === font.family
                  ? t("本机字体")
                  : font.family + " · " + t("本机字体")}
            </small>
          </div>
          <div className="reading-font-sample" style={{ fontFamily: family }}>
            <div lang="zh-CN">暮色落在书页上，窗外亮起了灯。</div>
            <div lang="en">At dusk, the windows fill with light.</div>
            {!family && <small>{t("字体不可用，已使用系统字体")}</small>}
          </div>
          <Menu>
            <Button size="icon" variant="ghost" aria-label={font.name + " · " + t("更多操作")}>
              <MoreIcon size={16} />
            </Button>
            <MenuContent aria-label={font.name}>
              <MenuItem
                onAction={() => {
                  setName(font.name);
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
        </>
      )}
    </div>
  );
}

export function ReaderFonts() {
  const fonts = useImportedFonts();
  const input = useRef<HTMLInputElement>(null);
  const [expanded, expand] = useState(() => location.hash === "#settings/reading-fonts");
  const [adding, add] = useState(false);
  const [busy, setBusy] = useState(false);
  const [local, list] = useState<string[]>([]);
  const { showToast } = useToast();
  const section = useRef<HTMLElement>(null);
  const [queryText, search] = useState("");
  const [known] = useState(() => [...installedFonts("zh"), ...installedFonts("en")]);
  const added = new Set(fonts.map((font) => font.family));
  const matches = (local.length ? local : known.map((f) => f.family)).filter(
    (name) => !added.has(name) && name.toLowerCase().includes(queryText.trim().toLowerCase()),
  );
  useLayoutEffect(() => {
    if (location.hash !== "#settings/reading-fonts" && !adding && !expanded) return;
    const frame = requestAnimationFrame(() => section.current?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [adding, expanded, fonts.length]);
  async function load() {
    setBusy(true);
    const query = (window as Window & { queryLocalFonts?: () => Promise<{ family: string }[]> }).queryLocalFonts;
    try {
      if (!query) throw Error();
      const families = await query.call(window);
      list([...new Set(families.map((f) => f.family))].sort());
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
      await importFont(source);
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
        { tone: "danger" },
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
            <div className="reading-font-list">
              {matches.map((name) => (
                <Button key={name} variant="ghost" size="sm" isDisabled={busy} onPress={() => void save(name)}>
                  {name}
                </Button>
              ))}
              {!matches.length && <div role="status">{t("没有匹配的字体")}</div>}
            </div>
          </div>
        )}
        {!!fonts.length && (
          <>
            <Button
              variant="ghost"
              className="reading-font-summary"
              aria-expanded={expanded}
              onPress={() => expand(!expanded)}
            >
              <span>
                {t("已添加字体")}
                <small>{fonts.length}</small>
              </span>
              <ChevronDownIcon size={16} />
            </Button>
            {expanded && (
              <div className="reading-font-items">
                {fonts.map((font) => (
                  <FontRow key={font.id} font={font} />
                ))}
              </div>
            )}
          </>
        )}
      </SettingsCard>
    </section>
  );
}
