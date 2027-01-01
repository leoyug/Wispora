import { FormCheckbox } from "@/src/components/ui/FormCheckbox";
import { ButtonStyleDescription } from "@/src/features/settings/ButtonStyleDescription";
import {initial} from '@/src/components/inspiration/LayoutPreferences'
import { Dialog, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import {
  TagsIcon,
  StarIcon,
  NewspaperIcon,
  CheckIcon,
  ArrowUpDownIcon,
  FolderIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SettingsIcon,
  MoonIcon,
  SunIcon,
  ContrastIcon,
  WarningIcon,
} from "@/src/components/ui/icons";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { FloatingAddMenu, ToolbarAddMenu } from "@/src/components/inspiration/FloatingAddMenu";
import { DigestEditionCard } from "@/src/components/inspiration/DigestEditionCard";
import { buildDigest } from "@/src/domain/digest";
import { DigestReadingRail } from "@/src/features/digest/DigestReadingRail";
import { digestEntryAnchor } from "@/src/features/digest/readingNavigation";
import { CollectionCard } from "@/src/components/inspiration/CollectionCard";
import { CollectionEmptyState } from "@/src/components/inspiration/CollectionEmptyState";
import { InspirationCard } from "@/src/components/inspiration/InspirationCard";
import { FavoriteArt, useFavoriteFeedback } from "@/src/components/inspiration/FavoriteButton";
import { ReadStatusButton } from "@/src/components/inspiration/ReadStatusButton";
import { BrandLogo } from "@/src/components/brand/BrandLogo";
import { InspirationListItem } from "@/src/components/inspiration/InspirationListItem";
import { LibraryLayoutSelect } from "@/src/components/inspiration/LibraryLayoutSelect";
import { SnapshotReader } from "@/src/features/library/SnapshotReader";
import { CollectionIconPicker } from "@/src/features/library/CollectionIconPicker";
import { CollectionIcon } from "@/src/features/library/CollectionIcon";
import { collectionIcons } from "@/src/domain/inspiration";
import { LibraryEmptyState } from "@/src/features/library/LibraryEmptyState";
import { AnchoredContextMenu } from "@/src/components/ui/ContextMenu";
import { LibraryNavigation } from "@/src/components/layout/AppShell";
import type { LibraryScope } from "@/src/domain/inspiration";
import { SidebarNavItem } from "@/src/components/layout/SidebarNavItem";
import { Badge } from "@/src/components/ui/Badge";
import { Breadcrumbs, BreadcrumbsItem } from "@/src/components/ui/Breadcrumbs";
import { ToggleGroup, ToggleGroupItem } from "@/src/components/ui/ToggleGroup";
import { Checkbox, CheckboxField, CheckboxGroup } from "@/src/components/ui/Checkbox";
import { Button, buttonStyles } from "@/src/components/ui/Button";
import { Card } from "@/src/components/ui/Card";
import { SettingsCard, SettingsGroup, SettingsRow, SettingsDisclosure, SettingsListHeader, SettingsLoadMore, SettingsActions } from "@/src/components/settings/SettingsPrimitives";
import { AiProviderPicker } from "@/src/components/ai/AiProviderPicker";
import type { AiProviderId } from "@/src/ai/types";
import { aiProviderPresets } from "@/src/ai/presets";
import { AiModelSelect } from "@/src/components/ai/AiModelSelect";
import { Field } from "@/src/components/ui/Field";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { FacetFilter } from "@/src/components/ui/FacetFilter";
import { KeyboardShortcut } from "@/src/components/ui/KeyboardShortcut";
import { RadioGroup } from "@/src/components/ui/RadioGroup";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { SelectedTagBar } from "@/src/components/ui/SelectedTagBar";
import { Switch } from "@/src/components/ui/Switch";
import { useToast } from "@/src/components/ui/Toast";
import { inspirationItems } from "@/src/data/demo";
import { SearchPreview } from "./SearchPreview";
import { ChapterDirectory } from "./ChapterDirectory";
import { ComponentPreview } from "./ComponentPreview";
import { ColorPreview, type ColorPreviewTab } from "./ColorPreview";
import { EffectsPreview, FoundationPreview } from "./FoundationPreview";
import { TypographyPreview } from "./TypographyPreview";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import { t, tf } from "@/src/i18n/ui";
import "./preview.css";

const dailyPreview = buildDigest("daily", inspirationItems[0]!.createdAt, inspirationItems);
const digestPreview = buildDigest("weekly", inspirationItems[0]!.createdAt, inspirationItems);
const previewReadingKey = "wispora.designSystem.readingPosition";

function readPreviewPosition() {
  const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (navigation?.type !== "reload") return;

  try {
    const saved: { hash?: unknown; scrollTop?: unknown; colorTab?: unknown; collapsedColorGroups?: unknown } | null = JSON.parse(sessionStorage.getItem(previewReadingKey) ?? "null");
    if (!saved || saved.hash !== window.location.hash || typeof saved.scrollTop !== "number" || !Number.isFinite(saved.scrollTop)) return;
    const colorTab: ColorPreviewTab = saved.colorTab === "semantic" ? "semantic" : "primitive";
    const collapsedColorGroups = Array.isArray(saved.collapsedColorGroups) ? saved.collapsedColorGroups.filter((group): group is string => typeof group === "string") : [];
    return { hash: saved.hash, scrollTop: Math.max(0, saved.scrollTop), colorTab, collapsedColorGroups };
  } catch {
    return;
  }
}

const chapters = {
  tokens: "颜色",
  typography: "字体",
  geometry: "间距与形状",
  effects: "效果与动效",
  guidelines: "使用规范",
  brand: "品牌",
  components: "共享组件",
  controls: "按钮与控件",
  search: "搜索面板",
  sidebar: "侧栏导航",
  breadcrumbs: "面包屑",
  filters: "筛选胶囊",
  checkboxes: "多选选项",
  forms: "表单",
  cards: "内容卡片",
  snapshots: "正文快照",
  digest: "简报",
  add: "添加入口",
  toast: "Toast 通知",
  layout: "布局与反馈",
  collections: "灵感集",
  "empty-states": "收藏库空状态",
} as const;

type Chapter = keyof typeof chapters;

const chapterGroups = [
  { title: "设计基础", ids: ["brand", "tokens", "typography", "geometry", "effects", "guidelines"] },
  { title: "组件与交互", ids: ["components", "controls", "search", "sidebar", "breadcrumbs", "filters", "checkboxes", "forms", "add", "toast"] },
  { title: "产品示例", ids: ["cards", "snapshots", "digest", "collections", "empty-states", "layout"] },
] satisfies ReadonlyArray<{ title: string; ids: Chapter[] }>;

const directoryGroups = chapterGroups.map(({ title, ids }) => ({
  title,
  chapters: ids.map((id) => ({ id, title: chapters[id] })),
}));
const chapterOrder = directoryGroups.flatMap(({ chapters }) => chapters);

function PreviewSection({ activeChapter, chapter, description, children }: {
  activeChapter: Chapter;
  chapter: Chapter;
  description: string;
  children: ReactNode;
}) {
  if (activeChapter !== chapter) return null;
  return (
    <section className="preview-section" aria-labelledby={`design-system/${chapter}`}>
      <div className="preview-section-title">
        <h2 id={`design-system/${chapter}`} tabIndex={-1}>{t(chapters[chapter])}</h2>
        <p>{description}</p>
      </div>
      <div className="preview-canvas">{children}</div>
    </section>
  );
}

export function DesignSystemPage({ onBack, currentChapter }: { onBack: () => void; currentChapter?: string }) {
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [confirmPreview, setConfirmPreview] = useState(false);
  const [savedPosition] = useState(readPreviewPosition);
  const [colorTab, setColorTab] = useState<ColorPreviewTab>(savedPosition?.colorTab ?? "primitive");
  const [collapsedColorGroups, setCollapsedColorGroups] = useState(savedPosition?.collapsedColorGroups ?? []);
  const lastChapterRoute = useRef<string>(undefined);
  const activeChapter = currentChapter && Object.hasOwn(chapters, currentChapter) ? currentChapter as Chapter : "tokens";
  const chapterIndex = chapterOrder.findIndex(({ id }) => id === activeChapter);
  const previousChapter = chapterOrder[chapterIndex - 1];
  const nextChapter = chapterOrder[chapterIndex + 1];

  useLayoutEffect(() => {
    const chapterRoute = currentChapter ?? "";
    if (lastChapterRoute.current === chapterRoute) return;
    const initialNavigation = lastChapterRoute.current === undefined;
    lastChapterRoute.current = chapterRoute;
    if (savedPosition && initialNavigation && savedPosition.hash === window.location.hash) {
      try {
        sessionStorage.removeItem(previewReadingKey);
      } catch {
        // Restoring the position does not depend on removing the saved entry.
      }
      window.scrollTo({ top: savedPosition.scrollTop, behavior: "instant" });
      return;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    if (!initialNavigation) {
      document.getElementById(`design-system/${activeChapter}`)?.focus({ preventScroll: true });
    }
  }, [activeChapter, currentChapter, savedPosition]);

  useEffect(() => {
    const savePosition = () => {
      try {
        sessionStorage.setItem(previewReadingKey, JSON.stringify({ hash: window.location.hash, scrollTop: window.scrollY, colorTab, collapsedColorGroups }));
      } catch {
        // The preview remains usable when session storage is unavailable.
      }
    };
    window.addEventListener("pagehide", savePosition);
    return () => window.removeEventListener("pagehide", savePosition);
  }, [colorTab, collapsedColorGroups]);

  const [previewSearch, setPreviewSearch] = useState("");
  const [previewStarred, setPreviewStarred] = useState(false);
  const favoriteFeedback = useFavoriteFeedback();
  const [previewArticleRead, setPreviewArticleRead] = useState(false);
  const previewItems = inspirationItems.slice(0, 3).map((item) => item.kind === "article" ? { ...item, isRead: previewArticleRead } : item);
  const [previewOrder,setPreviewOrder] = useState<"newest"|"oldest"|"updated">("newest");
  const [previewLayout,setPreviewLayout]=useState(()=>initial());
  const [previewChipKeys, setPreviewChipKeys] = useState(new Set<string>(["title"]));
  const [imageSelected, setImageSelected] = useState(false);
  const [moreLoaded, setMoreLoaded] = useState(false);
  const [listQuery,setListQuery]=useState("");
  const [previewGroup, setPreviewGroup] = useState(true);
  const [previewKinds, setPreviewKinds] = useState(["website", "article"]);
  const [checkedFields, setCheckedFields] = useState<string[]>(["title"]);
  const [isDark, setIsDark] = useState(document.documentElement.dataset.theme === "dark");
  useEffect(() => {
    const observer = new MutationObserver(() => setIsDark(document.documentElement.dataset.theme === "dark"));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  const { showToast, showUndoToast, updateToast, clearToasts } = useToast();
  const [previewScope, setPreviewScope] = useState<LibraryScope>("all");
  const iconAnchor = useRef<HTMLButtonElement>(null);
  const [showIcons, setShowIcons] = useState(false);
  const [activePreviewDestination, setActivePreviewDestination] = useState<"library" | "read-later" | "collections" | "digests">("collections");
  const [previewTags, setPreviewTags] = useState<string[]>(["design"]);
  const [previewProvider, setPreviewProvider] = useState<AiProviderId>("openai");
  const [previewModel, setPreviewModel] = useState("gpt-4.1-mini");
  const [previewCoverSource, setPreviewCoverSource] = useState("default");
  const [previewSort, setPreviewSort] = useState<"newest" | "oldest">("newest");
  const [previewSwitch, setPreviewSwitch] = useState(true);
  const [previewStorage, setPreviewStorage] = useState<"session" | "local">("session");
  const previewLoadingToast = () => {
    const id = showToast(t("正在整理收藏项"), { description: t("AI 正在生成描述与标签。"), isLoading: true });
    window.setTimeout(() => updateToast(id, t("整理完成"), { description: t("描述与标签已更新。"), tone: "success", isLoading: false }), 1200);
  };
  return (
    <div className="design-system-page">
      <ChapterDirectory groups={directoryGroups} activeChapter={activeChapter} onBack={onBack} />

      <main className="design-system-main">
        <div className="design-system-frame design-system-content">
          <PreviewSection activeChapter={activeChapter} chapter="tokens" description={t("色块以 Display-P3 渲染，十六进制为 sRGB 参考值。")}>
            <ColorPreview isDark={isDark} selectedTab={colorTab} onTabChange={setColorTab} collapsedGroups={collapsedColorGroups}
              onToggleGroup={(name) => setCollapsedColorGroups((groups) => groups.includes(name) ? groups.filter((group) => group !== name) : [...groups, name])} />
          </PreviewSection>
          <PreviewSection activeChapter={activeChapter} chapter="typography" description={t("从页面标题到辅助信息，按使用场景查看排版层级。")}>
            <TypographyPreview />
          </PreviewSection>
          <PreviewSection activeChapter={activeChapter} chapter="geometry" description={t("间距、尺寸、比例和圆角的实际取值。")}>
            <FoundationPreview isDark={isDark} />
          </PreviewSection>
          <PreviewSection activeChapter={activeChapter} chapter="effects" description={t("查看阴影变量并预览动效时长。")}>
            <EffectsPreview isDark={isDark} />
          </PreviewSection>
          <PreviewSection activeChapter={activeChapter} chapter="guidelines" description={t("适用于在 Figma 和代码中新增或修改设计变量与组件。")}>
            <div className="foundation-preview">
              <section>
                <h3>{t("设计原则")}</h3>
                <ul className="foundation-guidelines">
                  <li>{t("基础值由 Primitive 统一维护。按设计意图选择变量，数值相同的不同语义仍保留各自的变量。")}</li>
                  <li>{t("先复用已有变量和组件。仅在有明确需求时新增或扩展，逐步完善设计系统。")}</li>
                  <li>{t("在 Figma 和代码中保持命名、语义与映射一致，统一视觉语言和交互状态。")}</li>
                  <li>{t("遵循适用的 WCAG AA 要求，确保文字清晰可读、键盘焦点可见、交互状态可辨识。")}</li>
                </ul>
              </section>
              <section>
                <h3>{t("生成规则")}</h3>
                <ul className="foundation-guidelines">
                  <li>{t("先查找已有变量、共享组件及其变体。颜色、字号、间距和圆角等基础属性使用现有变量，字体沿用系统字体。")}</li>
                  <li>{t("主题相关颜色必须引用 Semantic。浅色和深色沿用同一语义名称，由主题切换其取值。通用间距和尺寸可直接引用 Primitive。")}</li>
                  <li>{t("新增变量时明确用途，避免重复定义，保留已有变量的原意。变量架构只包含 Primitive 和 Semantic 两层。")}</li>
                  <li>{t("新增或修改样式后，在浅色和深色主题中检查文字对比度、键盘焦点和相关交互状态。")}</li>
                </ul>
              </section>
            </div>
          </PreviewSection>
          <PreviewSection activeChapter={activeChapter} chapter="brand" description={t("Wispora 原始 Figma 导出：组合标志、图标和字标保持原始比例与 Display-P3 颜色，字标已转为轮廓。")}>
            <div className="brand-specimens">
              <BrandLogo className="brand-specimen-lockup" />
              <BrandLogo variant="mark" className="brand-specimen-mark" />
              <BrandLogo variant="wordmark" className="brand-specimen-wordmark" />
              <div className="brand-icon-sizes">{([16, 32, 48, 128] as const).map((size) => <figure key={size}><img src={`/icon/${size}.png`} width={size} height={size} alt={`Wispora ${size}px`} /><figcaption>{size}px</figcaption></figure>)}</div>
            </div>
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="components" description={t("标签输入、菜单、弹窗、提示、滚动区域与设置布局的真实组件。")}>
            <ComponentPreview />
            <div className="brand-icon-sizes">
              {[16, 18, 20, 22, 32].map((size) => (
                <figure key={size}>
                  <SearchIcon size={size} trigger="hover" />
                  <StarIcon size={size} variant="fill" />
                  <figcaption>{size}px</figcaption>
                </figure>
              ))}
            </div>
          </PreviewSection>
          <PreviewSection activeChapter={activeChapter} chapter="controls" description={t("通过既有 variant 扩展语义，而不是创建相似按钮。")}>
            <div className="component-stack">
              <div className="component-row">
                <Button variant="primary"><PlusIcon size={18} />{t("添加链接")}</Button>
                <Button variant="secondary"><SettingsIcon size={18} />{t("管理标签")}</Button>
                <AnchoredContextMenu label={t("更多")} trigger={<Button>{t("更多")}</Button>} actions={[
                  { id: "icon", label: t("图标底色"), icon: <ContrastIcon size={18} />, selectedId: "auto", children: [
                    { id: "auto", label: t("自动"), icon: <ContrastIcon size={18} />, onAction: () => {} },
                    { id: "light", label: t("浅底"), icon: <SunIcon size={18} />, onAction: () => {} },
                    { id: "dark", label: t("深底"), icon: <MoonIcon size={18} />, onAction: () => {} },
                  ] },
                ]} />
                <Button variant="contrast">{t("查看全部结果")}</Button>
                <Button variant="ghost">{t("取消")}</Button>
                <Button variant="preset">{t("预设")}</Button>
                <Button variant="preset" aria-current="true">{t("当前预设")}</Button>
                <Button variant="danger" onPress={() => setConfirmPreview(true)}><WarningIcon size={18} />{t("删除")}</Button>
                <ModalOverlay className="detail-overlay" isOpen={confirmPreview} onOpenChange={setConfirmPreview}>
                  <Modal><Dialog aria-label={t("收藏项详情")}>
                    <ConfirmDialog isOpen embedded title={t("删除收藏项")} description={t("此预览不会删除任何收藏。")} onConfirm={() => setConfirmPreview(false)} onClose={() => setConfirmPreview(false)} />
                  </Dialog></Modal>
                </ModalOverlay>
                <Button variant="primary" isDisabled>{t("正在保存")}</Button>
              </div>
              <div className="component-row" role="group" aria-label={t("立体按钮")}>
                <span>{t("立体按钮")}</span>
                <SettingsActions onPreview={()=>setPreviewGroup(true)}><Button size="sm" variant="primary" raisedVariant="raisedPrimary">{t("保存设置")}</Button></SettingsActions>
                <Button variant="raisedPrimary">{t("添加网站")}</Button>
                <Button variant="raisedContrast">{t("查看全部结果")}</Button>
                <Button variant="raisedSecondary">{t("导入收藏")}</Button>
                <Button variant="muted" size="sm">{t("检查更新")}</Button>
                <Button variant="muted" size="sm" isDisabled>{t("正在检查…")}</Button>
                <Button variant="raisedDanger">{t("确认删除")}</Button>
                <Button variant="raisedPrimary" isDisabled>{t("正在保存")}</Button>
              </div>
              <div className="component-row">
                <Switch controlOnly label={t("自动整理")} description={t("保存后生成描述与标签")} isSelected={previewSwitch} onChange={setPreviewSwitch} />
                <Switch label={t("停用状态")} isDisabled />
                <RadioGroup className="ai-key-storage" showOptionTooltips label={t("保存方式")} value={previewStorage} onChange={setPreviewStorage} options={[{ value: "session", label: t("仅当前会话") }, { value: "local", label: t("本地浏览器") }]} />
                <Badge>{t("产品设计")}</Badge><Badge variant="neutral">React Aria</Badge>
                <FacetFilter showSummary label={t("标签")} icon={<TagsIcon trigger="parent" size={20} aria-hidden="true" />} options={[{ id: "design", label: t("设计"), count: 15 }, { id: "react", label: "React", count: 8 }, { id: "motion", label: t("动效"), count: 6 }]} selectedValues={previewTags} onChange={setPreviewTags} searchable searchPlaceholder={t("搜索标签")} />
                <SelectMenu label={t("封面")} value={previewCoverSource} options={[
                  { value: "default", label: t("默认"), hint: t("页面 OG 图") },
                  { value: "og", label: t("页面 OG 图") },
                  { value: "screenshot", label: t("网站截图") },
                  { value: "refresh", label: t("重新生成"), separatorBefore: true },
                ]} onChange={value => { if (value !== "refresh") setPreviewCoverSource(value); }} />
                <SelectMenu label={t("排序方式")} value={previewSort} options={[{ value: "newest", label: t("最近收藏"), icon: <ArrowUpDownIcon size={16} /> }, { value: "oldest", label: t("最早收藏"), icon: <ArrowUpDownIcon size={16} /> }]} onChange={setPreviewSort} icon={<ArrowUpDownIcon size={18} aria-hidden="true" />} />
                <LibraryLayoutSelect<"newest"|"oldest"|"updated"> value={previewLayout.view==='l'?previewLayout.density:'cards'} cfg={previewLayout} change={setPreviewLayout} sort={previewOrder} onSort={setPreviewOrder} options={[{value:"newest",label:t("最近收藏")},{value:"oldest",label:t("最早收藏")},{value:"updated",label:t("最近更新")}]} />
              </div>
              <SettingsListHeader title={t("整理记录")} description={t("查看每条收藏的整理结果，失败后可用已保存的设置重试。")} placeholder={t("搜索收藏")} query={listQuery} onSearch={setListQuery}/>
              <SettingsCard>
                <div className="settings-list-row task-row" tabIndex={-1}><div><strong>Wispora</strong><span>{t("已完成")}</span></div></div>
                {moreLoaded ? <div className="settings-list-row task-row" tabIndex={-1}><div><strong>Wispora Docs</strong><span>{t("处理中")}</span></div></div> : <SettingsLoadMore onLoad={() => setMoreLoaded(true)} />}
              </SettingsCard>
              <SettingsCard className="file-list image-library">
                <div className="file-actions">
                  <FormCheckbox truncateLabel label={"Wispora / ".repeat(12) + t("封面图片")} description={t("封面图片")} isSelected={imageSelected} onChange={setImageSelected} />
                </div>
              </SettingsCard>
              <SettingsCard className="ai-settings-card">
                <SettingsGroup label={t("自动生成标签")} parent={
                  <Switch label={t("自动生成标签")} description={t("只生成有内容依据的标签，没有合适的标签时留空。")} isSelected={previewGroup} onChange={setPreviewGroup} />
                }>
                  {previewGroup && <Switch label={t("优先使用已有标签")} description={t("发送最多 100 个已有标签名称，减少近义标签。")} defaultSelected />}
                </SettingsGroup>
                <SettingsDisclosure expanded={previewExpanded} onExpandedChange={setPreviewExpanded} title={t("简报提示词")} description={t("告诉 AI 你希望它怎么写。留空时，AI 会按默认方式撰写。")}>
                  <SettingsRow title={t("简报标题")} description={t("每期简报最上方的标题。")}/>
                  <SettingsRow title={t("每条收藏的介绍")} description={t("打开简报后，每条收藏下方的推荐理由。")}/>
                </SettingsDisclosure>
                <SettingsRow title={t("按钮样式")} description={<ButtonStyleDescription />} />
                <SettingsRow title={t("整理效果预览")} description="Studio Kit · example.com">
                  <div className="ai-preview-tags"><Badge>UI</Badge><Badge>React</Badge><Badge>{t("设计系统")}</Badge></div>
                </SettingsRow>
                <SettingsRow title={t("整理范围")} control={<FacetFilter presentation="select" label={t("整理范围")} disallowEmptySelection selectedValues={previewKinds} onChange={setPreviewKinds} options={[{ id: "website", label: t("网站") }, { id: "article", label: t("文章") }, { id: "follow", label: t("关注源") }]} />} />
                <SettingsRow title={t("服务商")} control={<AiProviderPicker value={previewProvider} onChange={(id) => {
                  setPreviewProvider(id);
                  if (id !== "custom") setPreviewModel(aiProviderPresets[id].model);
                }} />} />
                <SettingsRow title="Endpoint" control={<Field key={previewProvider} label="Endpoint" defaultValue={previewProvider === "custom" ? "" : aiProviderPresets[previewProvider].endpoint} />} />
                <AiModelSelect provider={previewProvider} value={previewModel} onChange={setPreviewModel} />
                <SettingsRow title={t("测试连接")} description={t("发送最小请求，不保存当前表单或 API Key。")} control={<Button variant="muted" size="sm"><RefreshIcon size={18} aria-hidden="true" />{t("测试连接")}</Button>} />
              </SettingsCard>
              <SelectedTagBar tags={["设计", "React", "动效", "组件库", "可访问性"]} onRemove={() => undefined} actions={<div className="filter-result-actions"><Button variant="ghost" size="sm">{t("清除全部")}</Button></div>} />
            </div>
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="search" description={t("Intent UI Command Menu；类型与收藏时间单选、标签及字段多选；默认记录、筛选与结果使用独立状态。")}>
            <SearchPreview />
            <div className="component-row" aria-label={t("快捷键提示")}><KeyboardShortcut keys={["⌘", "K"]} /><KeyboardShortcut keys={["Esc"]} /><KeyboardShortcut keys={["⌘", "↵"]} /><KeyboardShortcut keys={["Ctrl", "K"]} /></div>
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="sidebar" description={t("内容类型始终展开，灵感集可折叠。")}>
            <div className="component-row" role="group" aria-label={t("灵感集图标")}>
              {collectionIcons.slice(0, 6).map(name => <CollectionIcon key={name} name={name} />)}
              <Button ref={iconAnchor} size="sm" onPress={() => setShowIcons(true)}>{t("更换图标")}</Button>
              {showIcons && <CollectionIconPicker anchor={iconAnchor} initial="layers" onCancel={() => setShowIcons(false)} onConfirm={() => setShowIcons(false)} />}
            </div>
            <div className="sidebar-component-preview library-shell">
              <div className="sidebar-navigation">
                <LibraryNavigation items={inspirationItems} activeScope={previewScope} destination={activePreviewDestination}
                  collectionCount={2} onScopeChange={scope=>{setPreviewScope(scope);setActivePreviewDestination("library");}}
                  onOpenReadLater={()=>setActivePreviewDestination("read-later")} onOpenCollections={()=>setActivePreviewDestination("collections")}
                  onCreateCollection={()=>showToast(t("新建灵感集"))}
                  pinnedNavigation={()=><SidebarNavItem icon={<FolderIcon size={20}/>} label={t("设计系统")} count={3} onPress={()=>setActivePreviewDestination("collections")} />} />
              </div>
              <div className="nav-list">
                <SidebarNavItem icon={<NewspaperIcon size={20} aria-hidden="true" />} label={t("内容简报")} count={activePreviewDestination === "digests" ? 12 : undefined} status={activePreviewDestination === "digests" ? undefined : t("有新简报")} isActive={activePreviewDestination === "digests"} onPress={() => setActivePreviewDestination("digests")} />
                <SidebarNavItem icon={<SettingsIcon size={20} aria-hidden="true" />} label={t("设置")} status={t("收藏库有变化，建议备份。")} onPress={() => showToast(t("收藏库有变化，建议备份。"))} />
              </div>
            </div>
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="breadcrumbs" description={t("显示当前页面标题，并提供返回上一级的入口。")}>
            <div className="component-stack">
              <Breadcrumbs aria-label={t("收藏库")}>
                <BreadcrumbsItem count={{ value: 128, label: tf("{count} 个收藏项", { count: 128 }) }}><span className="breadcrumb-title" aria-current="page">{t("全部内容")}</span></BreadcrumbsItem>
              </Breadcrumbs>
              <Breadcrumbs aria-label={t("灵感集路径")}>
                <BreadcrumbsItem href="?view=collections">{t("灵感集")}</BreadcrumbsItem>
                <BreadcrumbsItem count={{ value: 0, label: tf("{count} 个收藏项", { count: 0 }) }}><span className="breadcrumb-title" aria-current="page">{t("设计工具")}</span></BreadcrumbsItem>
              </Breadcrumbs>
            </div>
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="filters" description={t("Intent UI Toggle Group；单选可取消，多选可组合，保留键盘焦点与禁用状态。")}>
            <div className="component-stack">
            <ToggleGroup label={t("搜索字段胶囊示例")} labelIcon={<SearchIcon size={16} aria-hidden="true" />} selectionMode="multiple" selectedKeys={previewChipKeys} onSelectionChange={(keys) => setPreviewChipKeys(new Set([...keys].map(String)))}><ToggleGroupItem id="title">{t("标题")}</ToggleGroupItem><ToggleGroupItem id="description">{t("描述")}</ToggleGroupItem><ToggleGroupItem id="disabled" isDisabled>{t("禁用选项")}</ToggleGroupItem></ToggleGroup>
            <ToggleGroup label={t("横向标签胶囊示例")} selectionMode="multiple" scrollable>{["组件库", "设计系统", "设计工具", "图标库", "个人网站", "交互动效", "开发资源", "排版参考", "网页设计", "资源导航"].map((name) => <ToggleGroupItem key={name} id={name}>#{t(name)}</ToggleGroupItem>)}</ToggleGroup>
            <div className="component-row">{[...previewChipKeys].map((key) => <Badge key={key} variant="choice" removable onPress={() => setPreviewChipKeys((current) => new Set([...current].filter((value) => value !== key)))} aria-label={tf("移除示例 {name}", { name: key === "title" ? t("标题") : t("描述") })}>{key === "title" ? "标题" : "描述"}</Badge>)}</div>
            </div>
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="checkboxes" description={t("Intent UI Checkbox Group；覆盖选中、未选、禁用、键盘焦点及错误状态。")}>
            <div className="component-stack"><CheckboxGroup label={t("搜索字段示例")} value={checkedFields} onChange={setCheckedFields} description={t("可同时选择多个字段")}><div className="checkbox-group-options"><CheckboxField value="title"><Checkbox>{t("标题")}</Checkbox></CheckboxField><CheckboxField value="description"><Checkbox>{t("描述")}</Checkbox></CheckboxField><CheckboxField value="partial" isIndeterminate><Checkbox>{t("部分选择")}</Checkbox></CheckboxField><CheckboxField value="domain" isDisabled><Checkbox>{t("域名（禁用）")}</Checkbox></CheckboxField></div></CheckboxGroup><CheckboxGroup label={t("需要选择至少一项")} isInvalid value={[]}><CheckboxField value="example"><Checkbox>{t("错误状态")}</Checkbox></CheckboxField></CheckboxGroup></div>
          </PreviewSection>
          <PreviewSection activeChapter={activeChapter} chapter="forms" description={t("输入、搜索与描述共享焦点、圆角和表面规范。")}>
            <div className="form-preview">
              <Field label={t("名称")} defaultValue="Intent UI" />
              <Field label={t("来源链接")} defaultValue="https://intentui.com" />
              <Field label={t("描述（可选）")} placeholder={t("写下一段便于以后识别的描述")} multiline />
              <Field label={t("禁用选项")} defaultValue="Wispora" isDisabled />
              <div><h3>{t("书签内容")}</h3><Field label={t("书签 HTML 内容")} hideLabel placeholder={t("粘贴浏览器导出的书签 HTML 内容")} multiline /></div>
              <CompactSearchField aria-label={t("搜索示例")} placeholder={t("搜索标签")} value={previewSearch} onChange={setPreviewSearch} />
            </div>
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="cards" description={t("卡片、列表和紧凑列表支持批量选择。")}>
            <div className="card-layout-specimens">
              <div><span>{t("卡片排列")}</span><div className="card-preview-grid">{previewItems.map((item) => <InspirationCard key={item.id} item={item} onOpen={() => undefined} onTagClick={() => undefined} onToggleFavorite={() => undefined} />)}</div></div>
              <div><span>{t("批量选择")}</span><div className="inspiration-list">{previewItems.map((item,index) => <InspirationListItem key={item.id} item={item} selection={{checked: index===0, toggle:()=>undefined}} onOpen={()=>undefined} onTagClick={()=>undefined}/>)}</div></div>
              <div><span>{t("紧凑列表")}</span><div className="inspiration-list">{previewItems.map((item) => <InspirationListItem key={item.id} item={item} variant="compact" onOpen={() => undefined} onTagClick={() => undefined} start={() => undefined} />)}</div></div>
              <div><span>{t("列表排列")}</span><div className="inspiration-list">{previewItems.map((item) => <InspirationListItem key={item.id} item={item} onOpen={() => undefined} onTagClick={() => undefined} start={() => undefined} />)}</div></div>
              <div className="batch-actions">
                <Button variant="secondary" size="icon" aria-label={t(previewStarred ? "取消星标" : "添加星标")} onPress={() => {
                  favoriteFeedback.play(!previewStarred);
                  setPreviewStarred(!previewStarred);
                }}>
                  <FavoriteArt ref={favoriteFeedback.art} isFavorite={previewStarred} />
                </Button>
              </div>
              <ReadStatusButton isRead={previewArticleRead} onToggle={() => setPreviewArticleRead((current) => !current)} />
            </div>
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="snapshots" description={t("已标注语言的代码在浅色和深色主题中高亮，纯文本保留原样。")}>
            <SnapshotReader
              url="https://example.com/code"
              title={t("正文快照")}
              source="example.com"
              status={t("完整")}
              html={'<pre><code class="language-css">.example { color: inherit; }\n/* The current theme supplies the text color. Toggle line wrapping to read this longer comment without scrolling horizontally. */</code></pre><pre><code class="language-jsx">export const Example = () =&gt; &lt;span className="example"&gt;Wispora&lt;/span&gt;;</code></pre><pre>Plain text</pre>'}
              isArticle
            />
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="digest" description={t("期号使用 15px、500 字重的品牌橙，与日期基线对齐。红点表示未读。")}>
            <div className="flex flex-wrap gap-3">
              {(["v1", "v2", "v3"] as const).map(version => (
                <a key={version} className={buttonStyles({ variant: "secondary" })} href={`?digestDemo&reader=${version}#digest/28`} target="_blank" rel="noopener noreferrer">
                  {t("简报详情预览")} · {version.toUpperCase()}
                </a>
              ))}
            </div>
            <DigestEditionCard number={29} featured digest={digestPreview} href="?digestDemo#digest/29" />
            <div className="digest-edition-grid">
              <DigestEditionCard number={28} digest={{ ...dailyPreview, entries: dailyPreview.entries.slice(0, 1) }} href="#design-system" />
              <DigestEditionCard number={28} digest={{ ...digestPreview, coverStyle: "art" }} href="#design-system" />
              <DigestEditionCard number={27} digest={{ ...digestPreview, entries: [], retrospective: [], readAt: Date.now() }} href="#design-system" />
            </div>
            <DigestReadingRail preview visible sections={[{ id: "preview-websites", label: t("网站"), entries: digestPreview.entries.slice(0, 3) }, { id: "preview-articles", label: t("文章"), entries: digestPreview.entries.slice(3, 5) }]} activeSectionId="preview-websites" activeAnchorId={digestEntryAnchor("preview-websites", digestPreview.entries[0]!.id)} />
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="add" description={t("悬停、聚焦或点击主按钮后，展开带背景模糊的内容类型菜单，文字保持在按钮点击区域内。")}>
            <ToolbarAddMenu onSelect={()=>undefined}/>
            <FloatingAddMenu placement="preview" onSelect={() => undefined} />
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="toast" description={t("Rare UI 通知以最新消息为首，最多显示三层；悬停或聚焦展开，暂停计时，支持滑动关闭、撤回和异步状态更新。")}>
            <div className="component-stack">
              <div className="component-row">
                <Button variant="secondary" onPress={() => showToast(t("链接已复制"), { tone: "neutral" })}>{t("默认")}</Button>
                <Button variant="secondary" onPress={() => showToast(t("发现新的版本"), { description: t("重新打开工作台后即可使用。"), tone: "info" })}>{t("提示")}</Button>
                <Button variant="secondary" onPress={() => showToast(t("操作已完成"), { tone: "success" })}>{t("成功")}</Button>
                <Button variant="secondary" onPress={() => showToast(t("部分网站未补全"), { description: t("收藏已保存，可稍后重新整理。"), tone: "warning" })}>{t("警告")}</Button>
                <Button variant="secondary" onPress={() => showToast(t("复制链接失败"), { description: t("请检查浏览器剪贴板权限后重试。"), tone: "danger" })}>{t("错误")}</Button>
              </div>
              <div className="component-row">
                <Button variant="secondary" onPress={() => showToast(t("已应用筛选"), { action: { label: t("查看"), onPress: () => { showToast(t("当前正在查看筛选结果"), { tone: "info" }); } } })}>{t("普通操作")}</Button>
                <Button variant="secondary" onPress={() => showUndoToast(t("已删除收藏项"), { subject: "Rows is an unapologetically creative design collection", onUndo: () => { showToast(t("已撤回删除"), { tone: "success" }); } })}>{t("删除撤回")}</Button>
                <Button variant="secondary" onPress={() => showUndoToast(tf("已添加 {count} 个收藏项", { count: 4 }), { onUndo: () => { showToast(t("已撤回批量添加"), { tone: "success" }); } })}>{t("批量撤回")}</Button>
                <Button variant="secondary" onPress={() => showToast(t("正在整理收藏项"), { isLoading: true })}>{t("正在整理收藏项")}</Button>
                <Button variant="secondary" onPress={()=>showUndoToast(t("已标为星标"),{onUndo:()=>{showToast(t("已取消星标"))}})}>{t("已标为星标")}</Button>
                <Button variant="secondary" onPress={()=>showToast(t("截图失败，请重新选择「网站截图」后在原网页点击 Wispora 图标"), {tone:"danger"})}>{t("长文案")}</Button>
                <Button variant="secondary" onPress={previewLoadingToast}>{t("异步状态")}</Button>
                <Button variant="secondary" onPress={() => {
                  clearToasts();
                  showToast(t("链接已复制"), { tone: "success" });
                  showToast(t("部分网站未补全"), { description: t("收藏已保存，可稍后重新整理。"), tone: "warning" });
                  showUndoToast(tf("已添加 {count} 个收藏项", { count: 4 }), { onUndo: () => { showToast(t("已撤回批量添加"), { tone: "success" }); } });
                }}>{t("堆叠通知")}</Button>
                <Button variant="secondary" onPress={clearToasts}>{t("清空通知")}</Button>
              </div>
            </div>
          </PreviewSection>

          <PreviewSection activeChapter={activeChapter} chapter="layout" description={t("面板靠色调和间距分层；关键反馈同时使用图标与文字。")}>
            <div className="layout-preview">
              <Card className="layout-nav"><strong>{t("内容类型")}</strong><span className="is-selected">{t("网站")}</span><span>{t("文章")}</span><span>{t("关注源")}</span></Card>
              <Card className="layout-main"><div className="feedback success"><CheckIcon size={18} /><span><strong>{t("添加成功")}</strong>{t("链接已保存，正在后台整理。")}</span></div><div className="skeleton-lines"><i /><i /><i /></div></Card>
            </div>
          </PreviewSection>
          <PreviewSection activeChapter={activeChapter} chapter="collections" description={t("文件夹最多预览三个最近加入的收藏项。悬停时文件夹上浮，前盖轻开。")}>
            <div className="collection-grid">
              <CollectionCard name={t("设计参考")} count={3} covers={previewItems.slice(0, 3)} onOpen={() => showToast(t("打开灵感集"))} onRename={() => showToast(t("重命名灵感集"))} onDelete={() => showToast(t("删除灵感集"))} />
              <CollectionCard name={t("浏览器扩展的界面设计、交互动效与无障碍参考")} count={0} covers={[]} onOpen={() => showToast(t("打开灵感集"))} onRename={() => showToast(t("重命名灵感集"))} onDelete={() => showToast(t("删除灵感集"))} />
            </div>
            <CollectionEmptyState onCreate={() => showToast(t("新建灵感集"))} />
            <CollectionEmptyState onClear={() => showToast(t("清除搜索与筛选"))} onSearch={() => showToast(t("调整搜索与筛选"))} />
          </PreviewSection>
          <PreviewSection activeChapter={activeChapter} chapter="empty-states" description={t("区分首次添加、当前范围为空和筛选无结果；恢复操作与当前状态一致。")}>
            <div className="empty-state-preview">
              {(["library", "scope", "filtered"] as const).map((kind) => <LibraryEmptyState key={kind} kind={kind} scope="favorites" onAdd={() => showToast(t("添加网站"))} onImport={() => showToast(t("导入收藏"))} onShowAll={() => showToast(t("查看全部收藏"))} onClear={() => showToast(t("清除搜索与筛选"))} />)}
              <EmptyState title={t("还没有往期简报")} description={t("完整的一周结束后，有收藏内容时会生成首期简报。")} icon={<NewspaperIcon size={32} />} />
            </div>
          </PreviewSection>
          <nav className="design-system-pagination" aria-label={t("相邻章节")}>
            {previousChapter && (
              <a href={`#design-system/${previousChapter.id}`} rel="prev">
                <span>{t("上一章")}</span>
                {t(previousChapter.title)}
              </a>
            )}
            {nextChapter && (
              <a href={`#design-system/${nextChapter.id}`} rel="next">
                <span>{t("下一章")}</span>
                {t(nextChapter.title)}
              </a>
            )}
          </nav>
        </div>
      </main>
    </div>
  );
}
