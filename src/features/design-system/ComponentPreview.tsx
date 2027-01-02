import { BackupScopeRow, useBackupScope } from "@/src/features/settings/BackupScopeRow";
import { InlineHelp } from "@/src/components/ui/InlineHelp";
import { ButtonStyleDescription } from "@/src/features/settings/ButtonStyleDescription";
import { DisclosureGroup, Disclosure, DisclosurePanel, DisclosureTrigger } from "@/src/components/ui/DisclosureGroup";
import { CopyIcon, PencilIcon, TrashIcon } from "@/src/components/ui/icons";
import { useRef, useState } from "react";
import { Button } from "@/src/components/ui/Button";
import { Tab, TabList, TabPanel, Tabs } from "@/src/components/ui/Tabs";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import { ContextMenu } from "@/src/components/ui/ContextMenu";
import { Dialog, FormDialogHeader, FormDialogFooter, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { Menu, MenuContent, MenuItem } from "@/src/components/ui/Menu";
import { FacetFilterOption, FacetOptions } from "@/src/components/ui/FacetFilter";
import { KeywordInput, TagInput } from "@/src/components/ui/TagInput";
import { Tooltip } from "@/src/components/ui/Tooltip";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { Field, PasswordField } from "@/src/components/ui/Field";
import { FilePickerButton } from "@/src/components/ui/FilePickerButton";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { SelectedTagBar } from "@/src/components/ui/SelectedTagBar";
import { FavoriteButton } from "@/src/components/inspiration/FavoriteButton";
import { SiteIcon } from "@/src/components/inspiration/SiteIcon";
import { TagSummary } from "@/src/components/inspiration/TagSummary";
import { CoverArt } from "@/src/components/inspiration/CoverArt";
import { SettingsCard, SettingsHeader, SettingsRow, SettingsSectionHeading } from "@/src/components/settings/SettingsPrimitives";
import { BookmarkImportFields } from "@/src/components/import/BookmarkImportFields";
import type { LibraryItem } from "@/src/domain/inspiration";
import { t } from "@/src/i18n/ui";

const previewCover: LibraryItem["cover"] = { label: "网站", background: "", foreground: "", motif: "type" };
const coverExamples = [
  { id: "cover-preview-1", title: "图形与色彩", cover: previewCover },
  { id: "cover-preview-2", title: "A Field Guide to Digital Gardens", cover: previewCover },
  { id: "cover-preview-3", title: "Wispora", cover: { ...previewCover, image: "/assets/covers/inspiration-growth.png" } },
];

export function ComponentPreview() {
  const backupScope = useBackupScope("custom");
  const [tags, setTags] = useState<string[]>(["React"]);
  const [folders, setFolders] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState(["Design", "Motion"]);
  const [segment, setSegment] = useState<"single" | "multiple">("single");
  const [selectedFileName, setSelectedFileName] = useState("");
  const [query, setQuery] = useState("");
  const [formName, setFormName] = useState("");
  const [dialog, setDialog] = useState<"form" | "remove" | "confirm" | null>(null);
  const [context, setContext] = useState<{ x: number; y: number } | null>(null);
  const [keywords, setKeywords] = useState("Design Motion");
  const [favorite, setFavorite] = useState(false);
  const [html, setHtml] = useState("");
  const [enrich, setEnrich] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const contextTrigger = useRef<HTMLButtonElement>(null);
  const tagsOptions = ["React", "Design", "Motion", "Type"].map((name) => ({ id: name, name, normalizedName: name.toLowerCase(), usageCount: 1, createdAt: 0, updatedAt: 0 }));
  const closeContext = () => { setContext(null); requestAnimationFrame(() => contextTrigger.current?.focus()); };
  return <div className="component-stack">
    <h3>{t("标签页示例")}</h3>
    <Tabs variant="pill" aria-label={t("标签页示例")}>
      <TabList>
        <Tab id="primitive">{t("基础变量")}</Tab>
        <Tab id="semantic">{t("语义变量")}</Tab>
        <Tab id="disabled" isDisabled>{t("停用状态")}</Tab>
      </TabList>
      <TabPanel id="primitive">{t("浅色和深色主题共用的基础值。")}</TabPanel>
      <TabPanel id="semantic">{t("按界面用途选择的变量。")}</TabPanel>
    </Tabs>
    <SegmentedControl wide label={t("添加方式")} value={segment} onChange={setSegment}
      options={[{ id: "single", label: t("单个") }, { id: "multiple", label: t("多个") }]} />
    <h3>{t("标签输入与普通搜索")}</h3>
    <FacetOptions>
      {tagsOptions.slice(0, 3).map(({ id, name }) => (
        <FacetFilterOption key={id} label={name} isSelected={tags.includes(name)}
          onChange={(add) => setTags(add ? [...tags, name] : tags.filter((tag) => tag !== name))} />
      ))}
    </FacetOptions>
    <TagInput label={t("标签")} tags={tags} options={tagsOptions} onChange={setTags} />
    <TagInput closeOnSelect placement="bottom" label={t("标签（可选）")} tags={tags} options={tagsOptions} onChange={setTags} />
    <KeywordInput label={t("关注方向")} placeholder={t("留空时自动提炼重点")} defaultValue={keywords} maxLength={300} onChange={setKeywords} />
    <TagInput collections placement="inline" label={t("加入灵感集")} tags={folders} options={tagsOptions} onChange={setFolders} />
    <SelectedTagBar tags={selectedTags} onRemove={(tag) => setSelectedTags((current) => current.filter((item) => item !== tag))} />
    <CompactSearchField aria-label={t("搜索示例")} placeholder={t("搜索标签")} value={query} onChange={setQuery} />
    <h3>{t("菜单、弹窗与提示")}</h3>
    <div className="component-row">
      <Menu><Button>{t("打开菜单")}</Button><MenuContent placement="bottom start" aria-label={t("菜单示例")}>
        <MenuItem id="edit" textValue={t("编辑名称")} onAction={() => setFeedback("编辑名称")}><PencilIcon size={18} /><span>{t("编辑名称")}</span></MenuItem>
        <MenuItem id="copy" textValue={t("复制")} onAction={() => setFeedback("复制")}><CopyIcon size={18} /><span>{t("复制")}</span></MenuItem>
        <MenuItem id="disabled" textValue={t("禁用选项")} isDisabled><PencilIcon size={18} /><span>{t("禁用选项")}</span></MenuItem>
        <MenuItem id="delete" textValue={t("删除")} danger separatorBefore onAction={() => setDialog("confirm")}><TrashIcon size={18} /><span>{t("删除")}</span></MenuItem>
      </MenuContent></Menu>
      <Button ref={contextTrigger} onPress={() => { const rect = contextTrigger.current!.getBoundingClientRect(); setContext({ x: rect.left, y: rect.bottom }); }} onContextMenu={(event) => { event.preventDefault(); setContext({ x: event.clientX, y: event.clientY }); }}>{t("打开右键菜单")}</Button>
      <Button onPress={() => setDialog("remove")}>{t("移除图片")}</Button>
      <Button onPress={() => setDialog("form")}>{t("打开表单弹窗")}</Button>
      <Button onPress={() => setDialog("confirm")}>{t("打开确认弹窗")}</Button>
      <FilePickerButton multiple accept=".zip,.wsp,.json" onSelect={(_,files)=>setSelectedFileName(files.map(f=>f.name).join(", "))}>{t("选择备份文件")}</FilePickerButton>
      <FilePickerButton accept="image/*" onSelect={(file) => setSelectedFileName(file.name)}>{t("更换封面")}</FilePickerButton>
      <span role="status">{selectedFileName}</span>
      <Tooltip content={t("支持悬停与键盘聚焦")}><Button>{t("提示气泡")}</Button></Tooltip>
    </div>
    <p role="status">{t(feedback)}</p>
    {context ? <ContextMenu label={t("菜单示例")} position={context} onClose={closeContext} actions={[{ id: "edit", label: t("编辑名称"), icon: <PencilIcon size={18} />, onAction: () => setFeedback("编辑名称") }, { id: "disabled", label: t("禁用选项"), icon: <PencilIcon size={18} />, disabled: true, onAction: () => undefined }, { id: "delete", label: t("删除"), icon: <TrashIcon size={18} />, separatorBefore: true, danger: true, onAction: () => setDialog("confirm") }]} /> : null}
    <ModalOverlay className="detail-overlay" isOpen={dialog === "remove"} isDismissable onOpenChange={open => !open && setDialog(null)}>
      <Modal className="form-modal">
        <Dialog className="form-dialog">{({ close }) => <>
          <FormDialogHeader icon="trash" title={t("移除图片？")} description={t("此操作只演示组件，不会修改收藏库。")} closeLabel={t("关闭")} onClose={close} />
          <footer className="form-dialog-footer">
            <Button variant="ghost" onPress={close}>{t("取消")}</Button>
            <Button variant="danger" raisedVariant="raisedDanger" onPress={close}>{t("永久移除")}</Button>
          </footer>
        </>}</Dialog>
      </Modal>
    </ModalOverlay>
    <ConfirmDialog pendingLabel={t("删除中…")} isOpen={dialog === "confirm"} title={t("删除示例？")} description={t("此操作只演示组件，不会修改收藏库。")} onClose={() => setDialog(null)} onConfirm={() => setFeedback("操作已完成")} />
    <ModalOverlay className="detail-overlay" isOpen={dialog === "form"} isDismissable onOpenChange={(open) => !open && setDialog(null)}><Modal className="form-modal"><Dialog className="form-dialog">{({ close }) => <form onSubmit={(event) => { event.preventDefault(); setFeedback("操作已完成"); close(); }}><FormDialogHeader title={t("表单示例")} description={t("固定标题与操作栏，中间内容可滚动。")} icon="pencil" closeLabel={t("关闭")} onClose={close} /><div className="form-dialog-body"><Field label={t("名称")} value={formName} onChange={setFormName} autoFocus /><Field label={t("描述（可选）")} multiline /><PasswordField label={t("备份密码")} autoComplete="new-password" /><Field label={t("禁用选项")} isDisabled value="Wispora" /><p className="form-error" role="alert">{t("错误状态")}</p></div><FormDialogFooter onCancel={close} isSubmitDisabled={!formName.trim()} submitLabel={t("保存")} /></form>}</Dialog></Modal></ModalOverlay>
    <h3>{t("行内说明")} · InlineHelp</h3>
    <div className="component-row">
      <InlineHelp label={t("简短说明")}>{t("支持悬停与键盘聚焦")}</InlineHelp>
      <span><ButtonStyleDescription /></span>
    </div>

    <h3>{t("图标、封面与标签展开")}</h3>
    <div className="component-row preview-favorite"><FavoriteButton isFavorite={favorite} onToggle={() => setFavorite((value) => !value)} showLabel /><SiteIcon item={{ url: "", siteIcon: "/icon/32.png" }} /><SiteIcon item={{ url: "", siteIcon: "/icon/32.png" }} variant="avatar" /><SiteIcon item={{ url: "" }} /></div>
    <TagSummary previewLimit={1} tags={["Interaction", "Design", "Motion"]} onTagClick={setFeedback} />
    <TagSummary tags={["React", "Design", "Motion", "Type", "CSS"]} onTagClick={setFeedback} />
    <div className="card-preview-grid">{coverExamples.map((item) => <CoverArt key={item.id} item={item} />)}</div>
    <h3>{t("纵向滚动区域")}</h3><ScrollArea orientation="vertical" style={{ maxHeight: 64 }}>{tagsOptions.map(tag => <p key={tag.id}>{tag.name} · Wispora design system</p>)}</ScrollArea>
    <h3>{t("横向滚动区域")}</h3><ScrollArea orientation="horizontal"><div className="preview-scroll-items">{tagsOptions.map((tag) => <span key={tag.id}>{tag.name} · Wispora design system</span>)}</div></ScrollArea>
    <SettingsHeader title={t("设置布局示例")} description={t("设置页与简报共用的布局组件。")} />
    <SettingsSectionHeading title={t("模型与连接")} description={t("选择服务并配置请求地址、模型和 API Key。")} />
    <SettingsCard><SettingsRow title={t("名称")} description={t("支持悬停与键盘聚焦")} control={<Field label={t("名称")} defaultValue="Wispora" />} /><SettingsRow title={t("加载状态")} control={<Button isDisabled={pending} onPress={() => setPending(true)}>{pending ? t("正在保存") : t("保存")}</Button>}><Button variant="ghost" onPress={() => setPending(false)}>{t("重置示例")}</Button></SettingsRow></SettingsCard>
    <SettingsSectionHeading title={t("数据备份", "settingsNav")} />
    <SettingsCard className="backup-settings-card"><BackupScopeRow {...backupScope} sizes={{base: 41200, collections: 2500, images: 12000000, text: 65000, digests: 2000, preferences: 630}} /></SettingsCard>
    <SettingsSectionHeading title={t("折叠列表")} />
    <SettingsCard>
      <DisclosureGroup allowsMultipleExpanded defaultExpandedKeys={["first"]}>
        <Disclosure id="first"><DisclosureTrigger>{t("当前版本")}</DisclosureTrigger><DisclosurePanel><div>{t("支持悬停与键盘聚焦")}</div></DisclosurePanel></Disclosure>
        <Disclosure id="second"><DisclosureTrigger>{t("更新日志")}</DisclosureTrigger><DisclosurePanel><div>{t("所有版本")}</div></DisclosurePanel></Disclosure>
        <Disclosure id="disabled" isDisabled><DisclosureTrigger>{t("加载状态")}</DisclosureTrigger><DisclosurePanel><div>{t("加载")}</div></DisclosurePanel></Disclosure>
      </DisclosureGroup>
    </SettingsCard>
    <h3>{t("书签导入表单")}</h3><BookmarkImportFields value={html} onChange={setHtml} enrichMetadata={enrich} onEnrichChange={setEnrich} />
  </div>;
}
