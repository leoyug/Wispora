import { useRef, useState } from "react";
import { SettingsCard, SettingsRow, SettingsSectionHeading } from "@/src/components/settings/SettingsPrimitives";
import { Button } from "@/src/components/ui/Button";
import { Field } from "@/src/components/ui/Field";
import { Menu, MenuContent, MenuItem } from "@/src/components/ui/Menu";
import { MoreIcon } from "@/src/components/ui/icons";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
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
    <SettingsRow
      title={font.name}
      description={
        <>
          {font.file ? t("字体文件") : t("本机字体")}
          {!font.file && font.name !== font.family && " · " + font.family}
          <br />
          <span style={{ fontFamily: family }}>
            {family ? "灵感收藏 · A quiet afternoon" : t("字体不可用，已使用系统字体")}
          </span>
        </>
      }
      control={
        edit ? (
          <>
            <Field label={t("显示名称")} value={name} onChange={setName} />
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
          </>
        ) : (
          <Menu>
            <Button size="icon" variant="ghost" aria-label={t("更多操作")}>
              <MoreIcon size={16} />
            </Button>
            <MenuContent aria-label={font.name}>
              <MenuItem
                onAction={() => {
                  setName(font.name);
                  setEdit(true);
                }}
              >
                {t("重命名")}
              </MenuItem>
              <MenuItem danger onAction={() => void remove().catch(fail)}>
                {t("移除")}
              </MenuItem>
            </MenuContent>
          </Menu>
        )
      }
    />
  );
}

export function ReaderFonts() {
  const fonts = useImportedFonts();
  const input = useRef<HTMLInputElement>(null);
  const [expanded, expand] = useState(false);
  const [adding, add] = useState(false);
  const [busy, setBusy] = useState(false);
  const [local, list] = useState<string[]>([]);
  const { showToast } = useToast();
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
      className="settings-form-section"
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
            <Button size="sm" aria-expanded={adding} onPress={() => add(!adding)}>
              {adding ? t("取消") : t("导入字体")}
            </Button>
          }
        />
        {adding && (
          <SettingsRow
            title="TTF · OTF · WOFF · WOFF2"
            control={
              <>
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
                {local.length ? (
                  <SelectMenu
                    isDisabled={busy}
                    label={t("本机字体")}
                    value=""
                    triggerLabel={t("本机字体")}
                    searchPlaceholder={t("搜索字体")}
                    options={local.map((value) => ({ value, label: value }))}
                    onChange={(value) => void save(value)}
                  />
                ) : (
                  <Button isDisabled={busy} variant="secondary" onPress={() => void load()}>
                    {t("本机字体")}
                  </Button>
                )}
                <Button isDisabled={busy} variant="secondary" onPress={() => input.current?.click()}>
                  {t("选择文件")}
                </Button>
              </>
            }
          />
        )}
        {!!fonts.length && (
          <SettingsRow
            title={t("已添加字体")}
            control={
              <Button variant="ghost" aria-expanded={expanded} onPress={() => expand(!expanded)}>
                {expanded ? t("收起") : t("展开")} ({fonts.length})
              </Button>
            }
          />
        )}
        {expanded && fonts.map((font) => <FontRow key={font.id} font={font} />)}
      </SettingsCard>
    </section>
  );
}
