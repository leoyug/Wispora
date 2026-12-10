# Wispora：技术栈方案

Date: 2026-09-05

## 1. 结论

V1 采用一套纯浏览器、本地优先、无后端的扩展技术栈：

```text
Manifest V3
WXT
React + TypeScript
Tailwind CSS v4 + Intent UI + React Aria Components
liquid-gooey
@lisse/react
Dexie + IndexedDB
Mozilla Readability + DOMPurify
MiniSearch + Intl.Segmenter
Zod + 可替换 AI Provider
Vitest + Playwright
pnpm + Biome
```

这套方案能满足当前的收藏、卡片管理、自动标签、正文快照和本地搜索，同时保留未来将管理界面迁移成托管网页的可能性。

## 2. 技术选型

| 层级 | 选择 | 用途 |
| --- | --- | --- |
| 扩展规范 | Manifest V3 | Chrome/Edge 扩展运行模型 |
| 扩展框架 | WXT | 管理 Manifest、入口、开发热更新和打包 |
| 编程语言 | TypeScript strict | 为领域模型、扩展消息和数据迁移提供类型保护 |
| UI | React | 构建卡片库、筛选器、详情面板和设置页 |
| 样式 | Tailwind CSS v4 | 承载 `DESIGN.md` 中的语义 token，并与 Intent UI 当前版本保持一致 |
| UI 组件 | Intent UI（源码归属项目） | 通过 shadcn registry 按需复制 Sidebar、SearchField、Tag Group、Modal、Menu 等组件 |
| 交互原语 | React Aria Components | 为 Intent UI 和项目自定义交互提供可访问性、键盘导航、国际化与焦点管理 |
| 添加入口动效 | liquid-gooey | 为三个真实 DOM 按钮提供克制的液态展开形变，并继承 reduced-motion |
| 局部内容动效 | cube-motion | 设置功能切换使用 `rise`，收藏项详情滚动内容使用 `reveal`；不接管 React Aria Modal 的开关与焦点管理 |
| 平滑圆角 | @lisse/react + Chromium `corner-shape` | 卡片与详情使用 Lisse 精确曲线；其他表面按 Lisse `0.6` 的视觉延展放大原生半径，使阴影、描边及焦点保持完整，旧浏览器使用原半径回退 |
| 主数据库 | IndexedDB + Dexie | 保存卡片、内容类型、星标、标签、正文和图片 Blob |
| 小型配置 | `chrome.storage.local` | 保存主题、界面偏好和 AI 配置 |
| 正文提取 | `@mozilla/readability` | 从当前 DOM 中提取可阅读正文 |
| HTML 清理 | DOMPurify | 防止快照 HTML 在扩展页面中执行恶意内容 |
| 本地搜索 | MiniSearch | 实现字段权重、前缀、模糊和全文搜索 |
| 中文分词 | `Intl.Segmenter` | 改善中英文混合内容的搜索效果 |
| AI 数据校验 | Zod | 校验描述和标签等结构化输出 |
| 单元测试 | Vitest | 测试纯函数、数据库迁移和搜索逻辑 |
| 端到端测试 | Playwright | 加载真实 MV3 扩展并验证完整流程 |
| 工具链 | pnpm + Biome | 依赖管理、格式化和静态检查 |

WXT 官方支持 React、Vue、Svelte 和 Solid，能为不同浏览器生成扩展，并提供文件式入口。对当前项目而言，它比直接维护 Manifest 和多个 Vite 入口更简单。Intent UI 面向 React、使用 Tailwind CSS v4，并通过 shadcn registry 将组件源码复制进项目；因此它可以运行在 WXT 的 React 入口中，不依赖 Next.js 或服务端能力。

参考：[WXT](https://wxt.dev/)、[WXT 前端框架支持](https://wxt.dev/guide/essentials/frontend-frameworks.html)、[Chrome Manifest V3](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)、[Intent UI 介绍](https://intentui.com/docs/getting-started/introduction)、[Intent UI 安装](https://intentui.com/docs/getting-started/installation)

### 2.1 Intent UI 使用规范

Intent UI 当前 registry 是共享 UI 组件的首选结构来源。组件通过 registry 按需复制到项目，源码由项目维护；不得把 Intent UI 当成运行时黑盒依赖，也不得在业务页面中绕过共享层直接拼装 React Aria 原语。

组件选择顺序：

1. 先复用 `src/components/ui/`、布局组件和领域组件中已有实现。
2. 缺少组件时查询 Intent UI 当前 registry；存在对应项则复制其源码和组合结构。
3. 使用 Wispora 的 Display-P3 语义 token、圆角、字号和状态样式完成视觉适配，同时保留 Intent UI 的 slot、受控 API、键盘行为和可访问性语义。
4. Intent UI 示例中的 Heroicons 统一替换为 `@remixicon/react`；侧栏仍使用 Figma 导出的品牌 SVG。
5. 只有 Intent UI 没有对应能力，或其通用实现无法满足已记录的扩展运行约束时，才允许新增专用组件，并在文档中记录原因。

当前组件映射：

| 项目组件 | Intent UI 对应组件 | 项目适配 |
| --- | --- | --- |
| `Button` | Button | 保留 `primary / secondary / ghost / danger` 语义与 Remix Icon |
| `Field` | Text Field | 单行与多行输入统一表面、焦点和描述字体 |
| `SearchField` | Search Field | 支持工作台快捷键与筛选内搜索 |
| `SelectMenu` | Select | 使用项目统一的 Popover 表面与工具栏触发器 |
| `Modal` / `Dialog` | Modal / Dialog | 统一遮罩、焦点陷阱、关闭恢复与详情状态机 |
| `Switch` | Switch | 使用 `SwitchField + SwitchButton`，覆盖开关、焦点和禁用态 |
| `RadioGroup` | Radio Group | 用于互斥选项，不用 checkbox 或 Switch 代替 |
| `CheckboxGroup` / `CheckboxField` / `Checkbox` | Checkbox | 沿用当前 registry 的 Group → Field → Button 分层、slot 与受控多选；通过 CheckboxIndicator 复用既有 FacetFilter 的 16px 形状与勾线，状态使用语义 token |
| `ToggleGroup / ToggleGroupItem` | Toggle Group | 表达可取消单选与多选胶囊；排列使用 `LibraryLayoutSelect` |
| `Badge` | Badge | 使用无 `#` 前缀的标签名称和标签语义色 |
| `Card` | Card | 作为无业务语义的基础表面，领域卡片另行组合 |
| `FacetFilter` | Popover + Search Field + Checkbox | 保留多选筛选、数量和清除操作 |
| `ToggleGroup` | Toggle Group | 2026-10-28 从 Intent UI 当前 registry 复制结构；搜索类型、时间及字段使用胶囊单选或多选，`FacetFilter` 的 inline 形式复用它 |
| `ScrollArea` | Scroll Area | 从 Intent UI 当前 registry 复制 wrapper／native viewport、方向、溢出标记与 rAF／ResizeObserver；横向扩展 DOM 滑块和既有 pointer-capture 拖动，ToggleGroup 可滚动形式复用 |
| 侧栏设置入口 | Menu | 锚定在侧栏设置按钮上方，具体任务再打开对应 Modal |
| `TagInput` | Combo Box + Tag Group 的专用组合 | 保留 Shadow Root Portal、视口定位、创建标签和滚动隔离，暂不直接替换为普通 ComboBox |

依赖边界：`features/`、`entrypoints/` 与领域组件不得直接导入 `react-aria-components`。React Aria import 只允许存在于 `src/components/ui/`；新增共享组件后必须在 `dashboard.html#design-system` 增加代表性的默认、选中、焦点或禁用示例，并运行 `pnpm check`。

## 3. 扩展结构

```text
entrypoints/
├── background.ts          # 事件协调、持久化任务、AI 请求
├── capture-page.ts        # 按需读取当前页面 DOM 和元数据
├── capture-overlay.tsx    # 按需注入的 Shadow DOM 快速收藏浮层
├── dashboard/             # 完整卡片管理页
└── options/               # AI Key、模型和界面设置

src/
├── db/                    # Dexie Schema、Repository 和数据迁移
├── domain/                # SavedItem、SavedItemKind、Tag、SavedView
├── capture/               # URL、元数据、正文和封面提取
├── search/                # MiniSearch 索引和中文分词
├── ai/                    # Provider 适配器、Prompt 和 Zod Schema
├── components/ui/         # 复制并定制后的 Intent UI 组件源码
├── components/inspiration/# InspirationCard、详情灯箱和图片浏览器
└── features/              # 添加、浏览、星标、标签与搜索等功能
```

### 扩展页面的职责

- **Dashboard**：通过底部悬浮入口添加网站、文章或关注源；左侧切换内容类型、星标与快捷视图；顶部搜索、多标签筛选和排序；主体呈现卡片墙、详情灯箱和图片浏览。
- **Capture Overlay**：用户点击浏览器工具栏图标后，由 Service Worker 使用 `activeTab + scripting` 按需注入；React 表单挂载在 Shadow DOM 中，标签下拉层可越过面板边界但不能越过网页视口。
- **Options**：配置 AI Provider、Endpoint、Model 和 API Key。
- **Content Script**：只在用户明确收藏时读取当前页面。
- **Service Worker**：协调消息、任务状态和失败重试，不保存只存在于内存的重要状态。

Manifest V3 的 Service Worker 会在闲置时停止，因此抓取和 AI 处理任务必须先持久化，再异步执行。

界面语言通过 `src/i18n/language.ts` 统一管理并保存在 `chrome.storage.local`，提供 `system | zh-CN | en-US` 三种偏好；未设置时默认 `zh-CN`。`system` 根据浏览器首选语言解析为中文或英文，并响应浏览器语言变化。Dashboard 与网页内快速收藏浮层共享偏好，界面文案即时更新。由于扩展存储限制在可信上下文内，浮层通过与 Service Worker 的 Runtime Port 接收初始语言和后续变更，不读取当前网页的 localStorage。Service Worker 在每次 AI 任务开始时读取当前生效语言用于新生成的描述与标签；切换偏好不修改 IndexedDB 中已保存的标题、描述或标签，也不重新排入 AI 队列。

共享 UI 层的 `LocaleProvider` 将当前语言传给 React Aria，确保内置控件的读屏提示与界面一致；通知区域独立订阅语言状态。开发预览通过 `storage` 事件同步多个工作台标签页。英文文案测试检查生产界面的静态翻译调用与插值参数，防止新增文案遗漏翻译。默认封面的可访问名称随界面语言切换，标题使用已保存的原文。

参考：[Chrome Service Worker 迁移说明](https://developer.chrome.com/docs/extensions/develop/migrate/to-service-workers)

## 4. 本地数据

### 4.1 数据边界

Dexie/IndexedDB 作为唯一业务数据源，保存：

- 收藏项、固定内容类型、星标、标签、灵感集及其归属关系、描述来源。旧快捷视图记录仅保留到用户完成一次性迁移。
- 已清理的正文文本与 HTML。
- 封面和缩略图 Blob。
- AI 任务状态和错误信息。
- 搜索索引的重建元数据。

`chrome.storage.local` 仅保存小型配置，不保存正文快照和大图。

Dexie 的 `useLiveQuery()` 可以观察 IndexedDB 查询：新项目保存或 AI 处理完成后，React 界面可自动刷新。

参考：[Dexie React 指南](https://dexie.org/docs/Tutorial/React)、[Chrome 扩展存储](https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies)

### 4.2 存储容量

V1 先使用默认存储配额，通过 `navigator.storage.estimate()` 监测使用量，并尝试通过 `navigator.storage.persist()` 提高数据持久性。

仅当真实快照数据证明存储限制是问题时，再申请 `unlimitedStorage` 权限。

### 4.3 搜索索引

MiniSearch 索引可以从 Dexie 重建，不是业务数据源。已实现字段权重为标题 5、标签 4、最终描述 3、域名 2、正文快照 1；内容类型由单一范围值精确过滤，不作为全文字段。

中文文本使用 `Intl.Segmenter("zh-CN", { granularity: "word" })` 自定义 MiniSearch tokenizer；英文保留小写化、前缀搜索和低度模糊匹配。

数据规模较大后，可将索引构建放入 Web Worker，不阻塞卡片页面。

`LibraryQuery` 统一关键词、单一范围、稳定标签 ID、`fields[]` 与可选 `timeRange`；搜索面板 `SearchDraft` 使用同一完整查询，并追加当前快捷视图、筛选页状态和立即查询版本。共用 `queryLibraryItems` 的字段并集、多词 AND、精确标签 AND、归档排除与相关性规则。`readSearchFields` 在 URL／历史边界把旧 `title-description` 展开为 `title` 和 `description`，按标题、描述、标签、域名、快照正文规范排序；空选择、无效输入或五项齐全统一为 `["all"]`。UI 中全部字段表现为五项均未限定，并明确说明默认搜索全部，不再设置字段预设或最后一项禁用。关键词提交默认最相关；URL 使用 `q / scope / tagId / field / time`，字段可重复，旧单一 `field` 与 `tag=名称` 链接可读。工作台条件数量计实际限定字段、精确标签及一个非默认时间，不计范围；面板结果页另显示可移除条件，筛选页不重复摘要。

搜索面板通过共享 Intent UI Command Menu 适配层实现 Autocomplete 的受控输入、虚拟焦点和可访问结果列表；外部 MiniSearch 负责匹配，不按标题二次过滤描述或正文命中。筛选只含类型、时间、标签和字段四组；类型、时间与字段使用 Intent UI 适配的共享 `ToggleGroup / ToggleGroupItem`，标签使用 `FacetFilter presentation="inline"`。可移除条件使用 `Badge variant="choice"`，与选项共用 choice-chip 几何；默认使用 muted／surface-secondary／0.5px 内描边，编辑控件选中使用 accent-soft／accent-ink 并去除描边，结果条件保持中性灰色且删除图标提供独立悬停反馈。选择与条件统一 `13px / 300 / 20px`、`4px 12px` 内边距、`12px` 间距、round 和 28／44px 最小高度。业务层不直接导入 React Aria。类型和时间为可取消单选，字段和精确标签为多选；没有额外标签浮层、候选计数查询或 Portal。原 Checkbox、Popover FacetFilter 的灰边、橙框、白色勾线与动画不变。输入查询防抖 200ms，结果绑定当前查询与索引版本，显式提交可立即执行排队查询；前 8 条按需提取命中片段，使用 React 文本与 mark，不拼接 HTML。

筛选标题是 `h2`；最近记录、筛选标题、条件摘要和结果统计统一为 12px／16px／400／text，首个小标题距输入分割线 16px，组名为 12px／300。“未限定时搜索全部字段”在标题后内联，以 12px／300／muted 呈现，并通过字段 ToggleGroup 的 aria-describedby 关联。正常默认页不渲染闲置提示状态行，加载、更新、失败和结果计数仍保留。精确标签候选与对应条件只在搜索展示层添加 `#`，存储、ID、其他页面及字段名称不变。标签横向滚动使用共享 ScrollArea：隐藏原生横向滚动条，保留原生 viewport 与触控板／触屏／键盘滚动，以 4px DOM 滑块显示状态；12px 指针轨道、8px 稳定留位。模块 hover、键盘可见焦点或拖动时绘制滑块，闲置无绘制、无布局位移；几何由 rAF、ResizeObserver 与溢出标记更新，拖动沿用 AppShell 的 pointer-capture 方式。样式收口 scroll-area.css，无新依赖或颜色。底栏桌面 64px、窄屏 68px；筛选取消／确定为桌面 64×32px、14px／400、左右内边距 11px、间距 12px，窄屏最小高 44px；结果提交高 32px，KeyboardShortcut 高 24px、字号 12px。默认记录页和筛选页通过 CommandMenu 的 stable 模式统一为 480px，受视口上限约束；结果页保留 content 模式。颜色、字号与几何由共享组件和语义 token 负责。

`timeRange` 的有效限定为 `today / week / month / year`，UI 分别显示今天、过去 7 天、过去 30 天、今年；缺失、未知或取消选择规范化为 `all`。`searchTimeStart` 使用本地时区零点，过去 7 天从今天前 6 天开始，过去 30 天从今天前 29 天开始，今年从 1 月 1 日开始；均包含今天并处理日历及夏令时边界。`week` 保留为 URL 和历史中的兼容键。`queryLibraryItems` 按收藏项 `createdAt` 过滤到当前时刻，未来时间记录不进入已限定结果；与类型、标签及全文查询共同生效，不触发网络读取。

`searchHistoryRepository` 经独立存储适配器保存最近搜索：扩展使用 `chrome.storage.local`，普通开发页面回退到 `localStorage`。只在显式提交完整结果时记录规范化关键词、范围、精确标签、`fields[]`、`timeRange` 与使用时间。旧标量 `field` 转为集合，缺失时间回退 `all`，标签 ID 去重排序；按关键词、范围、实际字段、标签 ID 与时间条件去重，保留最多 6 条。没有关键词、具体范围、标签或时间限制的记录丢弃，单独限定字段不构成有效空查询；纯标签或纯时间查询可以保存。面板从支持的四种范围历史中展示最近 3 条，选择后恢复所有可见约束；旧星标、未处理历史保留在存储中，但不提供恢复入口。读取或写入失败不阻断搜索。最近打开复用 repository 更新的 `lastOpenedAt`，只展示实际打开过的最多 4 条。本轮未增加依赖、浏览器权限、IndexedDB schema 迁移或备份格式，最近搜索不进入收藏库备份。此前[复选框校正](docs/design/command-search-checkbox-2026-10-28.md)、[视觉细化](docs/design/command-search-visual-2026-10-28.md)、[交互梳理](docs/design/command-search-interaction-2026-10-28.md)、[精确标签简化](docs/design/command-search-tag-simplification-2026-10-28.md)、[首次修订](docs/design/command-search-refinement-2026-10-28.md)与[二期验收](docs/design/command-search-phase-two-validation.md)保留各次行为及验证；当前规格见[搜索方案](docs/design/command-search.md)。

搜索草稿、预览详情 ID、筛选页状态与列表位置只存在本次面板会话中。打开时复制工作台关键词、字段、时间和生效标签，将侧栏星标／未处理范围转换为全部；其他范围直接继承。筛选页与默认／结果页互斥，中间单独滚动，固定底栏提供取消／确定；进入时保存筛选检查点，确定只更新面板草稿，取消、Esc 或顶部筛选切换恢复原条件和结果位置并保留当前关键词，清空操作同样可以取消。详情预览不写工作台查询 URL；关闭预览返回同次搜索，只有结果页的“查看全部”或提交快捷键应用完整草稿并尝试写入最近搜索，筛选页 Enter／提交快捷键只确定本次筛选。搜索不再接收或渲染 views 列表，快捷视图继续从侧栏调用；现有关联不变，手动改范围或标签清除标记，提交时仅保留仍与草稿范围及标签一致的视图。取消搜索保留原工作台条件和关联。预览可更新最近打开时间，仍不写最近搜索。搜索与详情互斥渲染，不建立嵌套 Modal 焦点陷阱。

参考：[MiniSearch](https://lucaong.github.io/minisearch/)

## 5. 网页采集

### 5.1 推荐流程

1. 用户可在 Dashboard 悬浮入口提交 URL，或点击插件按钮在当前网页打开收藏浮层；当前页浮层可选择内容类型并填写可选描述与标签。
2. 立即写入内容类型、URL、标题、域名、添加时间，以及存在时的用户描述。
3. 内容脚本读取当前页面已渲染的 DOM。
4. 提取 Open Graph、JSON-LD、favicon 和其他元数据。
5. 将克隆的 Document 交给 Mozilla Readability。
6. 使用 DOMPurify 清理提取出的 HTML。
7. 将 `cleanText` 和 `cleanHtml` 保存至 IndexedDB。
8. 按“用户描述 → 网页描述 → AI 总结”的优先级确定最终描述，同时异步生成标签；AI 不覆盖用户描述、人工调整的标签或用户选择的内容类型。用户在详情中切换内容类型时，repository 在同一事务中更新类型、刷新自动生成的标签并持久化新的 AI 任务，后台按新类型重新处理。

收藏项保存 `description` 与 `descriptionSource`。`descriptionSource` 取 `user | page | ai`，用于后台合并时保护用户输入，不作为卡片或列表中的额外展示信息。标签采集、生成、编辑和筛选流程保持不变。

采集优先读取用户正在查看的页面，不以后台请求作为默认选择。这对登录后页面和客户端渲染页面更可靠，也可以减少广泛的网站访问权限。手动添加时，用户可显式开启单站补全：Dashboard 对输入 URL 所属域名申请一次可选 Host Permission，Service Worker 使用不携带 Cookie 与 Referer 的受限请求读取公开 HTML，只提取标题、描述、canonical、favicon 和 Open Graph 封面，随后立即撤销权限。

Mozilla Readability 会修改传入的 DOM，因此必须传入页面克隆。Readability 不负责防止脚本注入，其生成的 HTML 必须由 DOMPurify 清理。

参考：[Mozilla Readability](https://github.com/mozilla/readability)、[DOMPurify](https://github.com/cure53/DOMPurify)

### 收藏网址规范化

当前页使用已打开标签页的地址，采集完成后以实际采集地址为准。手动添加和批量导入先保存输入地址，只有用户开启补全且请求成功后才使用最终响应地址。页面声明的 canonical 链接不覆盖实际地址，避免丢失区分子页面或文章的参数。

`normalizeUrl` 移除 `utm_*`、`ref`、末尾斜杠和已确认仅控制展示的站点参数。目前仅在 Sprrrint 首页移除 `limit`。其他查询参数和子页面路径保留。新增收藏、转换类型和合并恢复备份按内容类型与规范化 URL 去重。卡片和快照按采集后的地址识别来源，打开网页使用 `originalUrl`。快照相对链接使用实际采集地址或文档基准地址。补全元数据时保留已有正文和更完整的快照。历史记录不会批量合并。

### 5.2 权限策略

V1 建议权限：

```json
{
  "permissions": ["activeTab", "scripting", "storage"]
}
```

`activeTab` 在用户主动点击扩展时才临时授予当前页面访问权，可避免 V1 直接申请 `<all_urls>`。Manifest 另声明 `https://*/*` 为可选 Host Permission，但不会在安装时授予；手动补全和 AI Provider 只在用户操作后请求对应单一域名，任务结束或配置失效后撤销。

参考：[Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)

### 5.3 批量导入的限制

从书签 HTML 或批量 URL 导入时，扩展没有这些页面的 `activeTab` 权限，因此始终先保存 URL、标题和文件夹上下文。用户可显式开启批量补全，由浏览器一次确认本批次去重后的精确 Host Permission 集合；Service Worker 顺序读取公开 HTML，同时提取 favicon 与 Open Graph 封面，最后统一撤销全部权限。拒绝授权或单项失败不回滚已经导入的链接；默认关闭时卡片仅尝试公开的根目录 favicon 回退。

后续可选择：

- 用户访问相应页面时再补抓。
- 用户从单个收藏项发起补全，并主动授予指定站点的一次性可选 Host Permission。
- 未来引入后端抓取服务。

V1 不为了自动补全而要求读取所有网站。

## 6. 封面生成

封面按以下顺序选择：

1. 尺寸和比例合适的 Open Graph 图。
2. 图片缺失或重试后仍无法加载时，由共享 `CoverArt` 根据收藏项 ID 从 `public/assets/covers/gradient-wall/` 选择本地 WebP 背景，并实时叠加收藏标题。已有收藏和备份直接使用新样式，无需迁移。

站点 Logo 与 favicon 不进入封面候选，favicon 只作为站点图标。自动封面保存为远程图片 URL，卡片展示时直接加载；用户手动选择的封面保存为 Blob，展示时创建 Object URL。用户手动选择封面后，后续自动处理不得覆盖。

### 6.1 卡片墙布局

V1 使用 CSS Grid 加 `ResizeObserver` 计算 `grid-row-end` span，生成保持 DOM 阅读顺序的瀑布流。不要使用 CSS multi-column，因为它会让视觉顺序与键盘/屏幕阅读器顺序不一致。

封面宽高比应在采集时写入元数据，使首屏可在图片解码前预留空间并减少布局跳动。图片使用 `loading="lazy"` 和 `decoding="async"`；首屏可见的少量封面可以提升加载优先级。

V1 暂不为卡片墙增加第三方虚拟化库。只有在真实数据量和性能分析证明 DOM 数量成为瓶颈后，再评估 Intent UI Virtualizer 或专用的虚拟瀑布流实现，避免过早增加测量、焦点和滚动恢复复杂度。

### 6.2 详情灯箱与图片浏览

详情使用 Intent UI 的受控 `Modal`/`Dialog`，而不是 `Sheet`。Modal 内部维护 `detail | image` 两种视图状态：视觉上形成“详情灯箱 → 沉浸式图片浏览”两层，技术上复用一个焦点陷阱。

- `detail`：显示网页链接、封面、描述、内容类型、标签、快照状态和更多菜单。
- `image`：隐藏编辑区域，提供适合窗口、原始尺寸、缩放和拖动平移。
- 第一层 `Escape` 从图片模式返回详情；再次按下才关闭 Modal。
- 关闭后将焦点还给原卡片，并恢复内容墙滚动位置。
- 图片变换只使用 CSS `transform`，不通过修改宽高实现缩放。V1 可先实现按钮、滚轮和指针拖动，不强制增加图片查看器依赖。

Intent UI 的 Modal 支持受控状态、尺寸、遮罩样式和 sticky body，并以 React Aria ModalOverlay/Dialog 为底层，适合此场景。

参考：[Intent UI Modal](https://intentui.com/docs/components/overlays/modal)、[Intent UI Dialog](https://intentui.com/docs/components/overlays/dialog)

## 7. AI 接入

### 7.1 Provider 抽象

业务代码不直接依赖某一家 AI SDK，而是定义可替换接口：

```ts
interface AiProvider {
  analyze(input: PageSnapshot): Promise<PageAnalysis>
}
```

V1 先实现一个 OpenAI-compatible HTTP Provider，允许用户设置：

- Endpoint
- Model
- API Key

AI 输出必须是结构化 JSON，并通过 Zod Schema 校验。不合法输出进入可重试状态，不覆盖已有人工数据。

### 7.2 API Key 边界

纯浏览器扩展无法真正隐藏客户端 API Key。V1 作为个人工具时可接受用户自行提供 Key，但必须：

- 明确说明 Key 保存在本地浏览器。
- 默认不同步、不导出 Key。
- 提供“仅当前会话保留”选项。
- Key 和所属 Provider、Endpoint 的 origin 一起保存，读取时确认范围匹配。旧版 Key 在下次保存设置时写入所属范围。
- 草稿 Key 同样绑定输入时的 Provider 和 origin。会话 Key 与设置版本对应，配置写入成功后回收旧版本。
- AI 与收藏补全使用共享 Web Lock 协调授权请求、后台使用和回收。回收保留已启用 AI 的域名以及清单要求的权限。
- 只将必要的页面摘要发送给配置的 Provider。
- 在设置页显示风险提示。

若未来对外发布，应增加服务端代理、身份认证、限额和速率限制，不应将开发者密钥放入扩展。

参考：[OpenAI API Key 安全建议](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safet)

## 8. 本地搜索

V1 不引入 Elasticsearch、向量数据库或 SQLite WASM。MiniSearch 足以支持预期的个人收藏规模，并且可以按字段调整匹配权重。

工作台搜索结果由一个全部、内容类型、星标或未处理范围与多选精确标签、时间和关键词字段共同确定。搜索面板用类型胶囊可取消地单选网站、文章或关注源，无选中即全部；从星标或未处理打开时初始化为全部。时间单选、标签多选 AND、五字段多选 OR，字段未限定或选满即全部。筛选页只编辑，结果页呈现独立可移除条件，默认页呈现最近记录。工作台入口统计已生效精确标签、实际限定字段及一个非默认时间，不计范围。面板切范围保留词、时间、标签和字段，提交应用完整草稿；直接侧栏导航清临时标签并恢复最新，保留词、时间与字段。快捷视图仍只保存范围与标签 ID。

## 9. 状态管理

- 业务持久化状态：Dexie。
- Dexie 查询派生状态：`useLiveQuery()`。
- 页面内短期状态：React `useState` / `useReducer`。
- 已生效关键词、搜索字段、范围、收藏时间条件、快捷视图、标签 ID、排序、排列和当前详情项：URL search params，便于返回时恢复上下文；时间使用 `time` 参数，未提交搜索草稿不写 URL。
- 灯箱内部状态：组件内 reducer 管理 `closed | detail | image`，图片缩放和平移不写入持久化状态。

V1 不引入 Redux。如果后续出现大量跨页面临时状态，再评估 Zustand。

## 10. 测试策略

### Vitest

优先覆盖：

- URL 规范化与去重。
- 固定内容类型、星标和快捷视图组合过滤。
- 标签名称保留大小写并区分身份，搜索忽略大小写；近义词仍按语义合并。
- Dexie Schema 升级。
- Readability 提取与快照完整性判定。
- MiniSearch 中英文分词和字段权重。
- AI 结构化输出校验和错误恢复。

### Playwright

优先覆盖：

1. 在普通文章页收藏并生成卡片。
2. 收藏 SPA 和已登录页面时，至少保存 URL 和当前可见内容。
3. AI 不可用时，收藏和本地管理仍可使用。
4. 重复收藏不生成重复卡片。
5. 导入书签 HTML 和多个 URL。
6. 搜索、内容类型、星标与快捷视图筛选和居中详情灯箱保留当前上下文与滚动位置。
7. 选中多个标签后切换侧栏范围，标签被清空且排序恢复为“最新”；调用快捷视图只恢复范围与标签。
8. 点击卡片非交互区域打开详情；标签、星标、外链和更多菜单不会误触父级行为。
9. 未星标按钮只在卡片悬停或键盘聚焦时出现；`bookmark-line`、`bookmark-3-fill` 与侧栏计数能随点击正确往返。
10. 图片模式按一次 `Escape` 返回详情、再次按下关闭灯箱，关闭后焦点回到原卡片。
11. 用户在添加时填写的描述不会被网页采集或 AI 结果覆盖；未填写时依次采用网页描述和 AI 总结。
12. 卡片与紧凑卡片只显示一段最终描述，不渲染备注字段或重复说明；列表按 Figma 组件不显示描述。
13. `prefers-reduced-motion` 下灯箱和卡片不执行位移、缩放或背景模糊动画。

Playwright 测试 MV3 扩展时需使用持久化 Chromium Context 加载未打包扩展。

参考：[Playwright Chrome 扩展测试](https://playwright.dev/docs/chrome-extensions)

## 11. 不采用的技术

### Next.js

当前没有 SSR、公开页面或服务端路由需求。扩展内引入 Next.js 会增加构建和路由复杂度。

### Supabase、Firebase 或 PostgreSQL

V1 没有账户、同步和协作需求。提前引入托管数据库会改变隐私边界并增加运维。

### Electron 或 Tauri

它们会把项目变成独立桌面应用，与“所有操作均在浏览器内完成”的目标冲突。

### Redux

业务数据已由 Dexie 提供持久化和响应式查询，不需要再复制到一个全局内存 Store。

### Radix UI

Intent UI 已以 React Aria Components 作为交互原语。V1 不再同时引入 Radix UI，避免两套 Dialog、Popover、菜单和焦点管理模型并存，减少 bundle、样式覆盖和可访问性测试成本。

### 独立 Lightbox 组件库

详情灯箱和图片模式都可以在同一个 Intent UI Modal 中完成。V1 不额外引入 Lightbox 依赖；只有在后续需要复杂手势、旋转或多图预加载且自有实现难以维护时再评估。

### 向量数据库

V1 已明确不做语义搜索。本地全文检索足以验证“一分钟找回灵感”。

### 全站 Host Permission

V1 不申请或持有 `<all_urls>`。当前页收藏通过 `activeTab` 读取；手动添加的公开元数据补全只在用户显式开启后请求输入 URL 所属单一域名。批量导入也必须显式开启，只请求本批次实际 URL 的去重域名集合并在同一次浏览器确认中展示。两种流程都限制响应大小与时间、不携带登录 Cookie，并在任务结束后撤销权限。

## 12. 实施顺序

详细进度、阶段出口和发布门禁统一维护在 `ROADMAP.md`，本节只保留技术实施顺序：

1. **v0.3 Local Core**：补齐领域模型，建立 Dexie schema、迁移与 repository，把 Dashboard 从演示数组迁移到真实本地数据。
2. **v0.4 Capture & Snapshot**：实现 Popup 当前页添加、脚本采集、Readability、DOMPurify、正文快照和可恢复后台任务。
3. **v0.5 Organize & Find**：实现 MiniSearch、完整标签管理、编辑删除、站点组、快照阅读、图片浏览和 URL 状态恢复。
4. **v0.6 AI Assistant**：实现 Provider 设置、Zod 结构化输出、AI 描述与标签、失败恢复和人工重试。
5. **v1.0 Validation Release**：完成真实 MV3 端到端测试、Chrome/Edge 验收、可访问性和真实数据试用。

执行时必须先完成本地无 AI 闭环，再接入 AI。每个阶段的完成以 `ROADMAP.md` 定义的用户可观察行为为准。

## 13. 与产品文档的一致性

本方案遵循以下边界：

- 单人、单机、本地优先。
- 交付形式是浏览器扩展，管理界面是扩展内完整网页。
- 一击收藏优先于完成 AI 整理。
- 内容类型固定且互斥，标签表达具体语义，快捷视图负责组合筛选。
- V1 只保存收藏当下的一次正文快照。
- V1 不做版本监控、日报周刊、账户、云同步和语义搜索。
