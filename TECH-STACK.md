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
| 局部内容动效 | cube-motion | 设置功能切换使用 `rise`。详情通过 Web Animations API 控制共享图片及内容切换，用 CSS 过渡实现可中断的图片缩放。React Aria Modal 管理焦点边界 |
| 平滑圆角 | @lisse/react + Chromium `corner-shape` | 卡片使用 Lisse 精确曲线，详情面板与预览使用 Chromium 平滑圆角；其他表面按 Lisse `0.6` 的视觉延展放大原生半径，使阴影、描边及焦点保持完整，旧浏览器使用原半径回退 |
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

工作台按路由加载设置、简报列表和阅读页。切换时用 React 过渡保留当前界面，进入阅读页时等待页面模块和本地期刊就绪，视图过渡最多等待 180 毫秒。生产构建只对工作台拆分 React 运行时、无障碍控件依赖和 Dexie。快速收藏浮层保持单脚本注入，Shadow DOM 内的样式入口不扫描工作台工具类。

WXT 官方支持 React、Vue、Svelte 和 Solid，能为不同浏览器生成扩展，并提供文件式入口。对当前项目而言，它比直接维护 Manifest 和多个 Vite 入口更简单。Intent UI 面向 React、使用 Tailwind CSS v4，并通过 shadcn registry 将组件源码复制进项目；因此它可以运行在 WXT 的 React 入口中，不依赖 Next.js 或服务端能力。

参考：[WXT](https://wxt.dev/)、[WXT 前端框架支持](https://wxt.dev/guide/essentials/frontend-frameworks.html)、[Chrome Manifest V3](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)、[Intent UI 介绍](https://intentui.com/docs/getting-started/introduction)、[Intent UI 安装](https://intentui.com/docs/getting-started/installation)

### 2.1 Intent UI 使用规范

Intent UI 当前 registry 是共享 UI 组件的首选结构来源。组件通过 registry 按需复制到项目，源码由项目维护；不得把 Intent UI 当成运行时黑盒依赖，也不得在业务页面中绕过共享层直接拼装 React Aria 原语。

组件选择顺序：

1. 先复用 `src/components/ui/`、布局组件和领域组件中已有实现。
2. 缺少组件时查询 Intent UI 当前 registry；存在对应项则复制其源码和组合结构。
3. 使用 Wispora 的 Display-P3 语义 token、圆角、字号和状态样式完成视觉适配，同时保留 Intent UI 的 slot、受控 API、键盘行为和可访问性语义。
4. Intent UI 示例中的 Heroicons 统一替换为 `kubai-icons-react/line`；侧栏导航与工作台使用同一图标库。
5. 只有 Intent UI 没有对应能力，或其通用实现无法满足已记录的扩展运行约束时，才允许新增专用组件，并在文档中记录原因。

当前组件映射：

| 项目组件 | Intent UI 对应组件 | 项目适配 |
| --- | --- | --- |
| `Button` | Button | 保留 `primary / secondary / ghost / danger` 语义与 Kubai Line |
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
├── domain/                # SavedItem、SavedItemKind、Tag、灵感集与归属关系
├── capture/               # URL、元数据、正文和封面提取
├── search/                # MiniSearch 索引和中文分词
├── ai/                    # Provider 适配器、Prompt 和 Zod Schema
├── components/ui/         # 复制并定制后的 Intent UI 组件源码
├── components/inspiration/# InspirationCard、详情灯箱和图片浏览器
└── features/              # 添加、浏览、星标、标签与搜索等功能
```

### 扩展页面的职责

- **Dashboard**：通过底部悬浮入口添加网站、文章或关注源；左侧切换内容类型、星标与灵感集；顶部搜索、多标签筛选和排序；主体呈现卡片墙、详情灯箱和图片浏览。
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
- 收藏封面、长截图、简报封面原件及可再生预览。
- AI 任务状态和错误信息。
- 搜索索引的重建元数据。

`chrome.storage.local` 仅保存小型配置，不保存正文快照和大图。

0.8.11 的数据库 v12 将文件信息、原件、引用和预览分到 `localFiles`、`originals`、`fileLinks`、`previews`。SHA-256 标识原始字节，引用保留各自 MIME。收藏与简报通过 `MediaStore` 读写，替换和删除在业务事务中同步变更引用。归档保留引用，最后一个引用解除后才释放原件及预览。

v13 的 `migrationProgress` 分别记录收藏和简报的主键游标。初始化时在后台扫描，每批最多检查 16 条，处理一条含旧图片的记录后提交并让出执行权。写入原件、读回核对 SHA-256、替换内嵌数据和推进游标使用同一事务。失败时事务回滚，下次初始化续跑。迁移期间读取器兼容新旧记录。

v14 的 `searchTexts` 将快照前 540 个字符与其余正文分开保存，按每批 32 条回填。日常浏览只读摘要，搜索时才取完整纯文本并构建 MiniSearch 索引。快照新增、删除、撤销与恢复在同一事务更新搜索数据。工作台按 60 条追加，筛选、选择和详情顺序以完整结果为准。

预览由 `imageService` 读取。屏幕附近的控件共享请求和对象 URL，最后一个使用者离开后撤销 URL。长截图保存时在 `previewJobs` 写入分段任务，首选处理前台请求，后台逐段记录下一次读取位置。浏览器唤醒或重新打开工作台时恢复任务。按最近访问时间淘汰预览，`cacheState` 记录预览字节和清理代次，避免清理前正在解码的结果重新写入。设置保存在 `chrome.storage.local` 的 `wispora.cache`，详见[浏览性能测试](docs/performance-0.8.11.md)。

设置按表订阅容量变化，以原件元数据和缓存计数计算文件大小，重算从预览索引读取字节数。正文和其他记录以 UTF-8 JSON 估算，浏览器配额用于空间不足检查。共享原件按截图、收藏封面、简报图片的优先级仅计一次。移除原件时按确认时的引用集合逐个复核，事务内同时解除收藏和简报引用，任一冲突回滚整批。归档仍保留引用。

下载前扫描原件大小索引，写 ZIP 前用恢复规则检查记录格式和关联完整性，备份读取以 32 条为一批解析收藏与简报引用，写入时分块生成 JSONL。ZIP 文件和解压总量各限 512 MiB，旧版非 ZIP 限 100 MiB，均包含上限。完整备份写入 ZIP v2，收藏与简报按内容引用同一附件。排除本地文件指针和可再生截图预览，恢复时从原件重建预览，解码失败则保留原图。继续读取 ZIP v1 和旧 JSON。0.8.10 无法读取 ZIP v2。

数据库结构升级到第 10 版时移除标签的历史别名。单项编辑、批量添加和 AI 写入按当前 `normalizedName` 匹配。合并时在同一事务内迁移收藏及快捷视图引用、去重、重算使用次数并删除源标签。备份 v1 导出保留空数组 `aliases: []` 以兼容旧版读取器，恢复时忽略历史别名。

Dexie 的 `useLiveQuery()` 可以观察 IndexedDB 查询：新项目保存或 AI 处理完成后，React 界面可自动刷新。

参考：[Dexie React 指南](https://dexie.org/docs/Tutorial/React)、[Chrome 扩展存储](https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies)

### 4.2 存储容量

V1 先使用默认存储配额，通过 `navigator.storage.estimate()` 监测使用量，并尝试通过 `navigator.storage.persist()` 提高数据持久性。

仅当真实快照数据证明存储限制是问题时，再申请 `unlimitedStorage` 权限。

### 4.3 搜索索引

MiniSearch 索引可以从 Dexie 重建，不是业务数据源。已实现字段权重为标题 5、标签 4、最终描述 3、域名 2、正文快照 1；内容类型由单一范围值精确过滤，不作为全文字段。

中文文本使用 `Intl.Segmenter("zh-CN", { granularity: "word" })` 自定义 MiniSearch tokenizer；英文保留小写化、前缀搜索和低度模糊匹配。

数据规模较大后，可将索引构建放入 Web Worker，不阻塞卡片页面。

### 搜索会话

`LibraryQuery` 描述关键词、范围、标签 ID、字段、时间、星标、阅读状态和灵感集限定。工作台将固定浏览范围与可编辑类型分开传入查询。面板使用 `SearchDraft` 编辑条件。字段兼容与计数规则见 [searchQuery.ts](src/search/searchQuery.ts)，工作台另计所选类型。旧 `title-description` 展开为标题与描述，未选或选满五个字段均按全部字段处理。

搜索面板使用共享 Command Menu 管理输入、虚拟焦点和结果列表。MiniSearch 负责匹配，组件不按标题二次过滤。交互与控件规范见[搜索面板](docs/design/search.md)。

`timeRange` 的有效限定为 `today / week / month / year`，UI 分别显示今天、过去 7 天、过去 30 天、今年；缺失、未知或取消选择规范化为 `all`。`searchTimeStart` 使用本地时区零点，过去 7 天从今天前 6 天开始，过去 30 天从今天前 29 天开始，今年从 1 月 1 日开始；均包含今天并处理日历及夏令时边界。`week` 保留为 URL 和历史中的兼容键。`queryLibraryItems` 按收藏项 `createdAt` 过滤到当前时刻，未来时间记录不进入已限定结果；与类型、标签及全文查询共同生效，不触发网络读取。

`searchHistoryRepository` 经独立存储适配器保存最近搜索：扩展使用 `chrome.storage.local`，普通开发页面回退到 `localStorage`。只在显式提交完整结果时记录规范化关键词、范围、精确标签、`fields[]`、`timeRange` 与使用时间。旧标量 `field` 转为集合，缺失时间回退 `all`，标签 ID 去重排序；按关键词、范围、实际字段、标签 ID 与时间条件去重，保留最多 6 条。没有关键词、具体范围、标签或时间限制的记录丢弃，单独限定字段不构成有效空查询；纯标签或纯时间查询可以保存。面板从支持的四种范围历史中展示最近 3 条，选择后恢复所有可见约束；旧星标、未处理历史保留在存储中，但不提供恢复入口。读取或写入失败不阻断搜索。最近打开复用 repository 更新的 `lastOpenedAt`，只展示实际打开过的最多 4 条。本轮未增加依赖、浏览器权限、IndexedDB schema 迁移或备份格式，最近搜索不进入收藏库备份。此前[复选框校正](docs/design/command-search-checkbox-2026-10-28.md)、[视觉细化](docs/design/command-search-visual-2026-10-28.md)、[交互梳理](docs/design/command-search-interaction-2026-10-28.md)、[精确标签简化](docs/design/command-search-tag-simplification-2026-10-28.md)、[首次修订](docs/design/command-search-refinement-2026-10-28.md)与[二期验收](docs/design/command-search-phase-two-validation.md)保留各次行为及验证；当前规格见[搜索方案](docs/design/command-search.md)。

搜索草稿、预览详情 ID、筛选页状态与列表位置只存在本次面板会话中。打开时复制工作台关键词、字段、时间和生效标签，保留当前浏览范围和已选类型、状态。筛选页与默认／结果页互斥，中间单独滚动，固定底栏提供取消／确定；进入时保存筛选检查点，确定只更新面板草稿，取消、Esc 或顶部筛选切换恢复原条件和结果位置并保留当前关键词，清空操作同样可以取消。详情预览不写工作台查询 URL；关闭预览返回同次搜索，只有结果页的“查看全部”或提交快捷键应用完整草稿并尝试写入最近搜索，筛选页 Enter／提交快捷键只确定本次筛选。取消搜索保留原工作台条件。预览可更新最近打开时间，仍不写最近搜索。搜索与详情互斥渲染，不建立嵌套 Modal 焦点陷阱。

参考：[MiniSearch](https://lucaong.github.io/minisearch/)

## 5. 网页采集

### 5.1 推荐流程

1. 用户可在 Dashboard 悬浮入口提交 URL，或点击插件按钮在当前网页打开收藏浮层；当前页浮层可选择内容类型并填写可选描述与标签。
2. 立即写入内容类型、URL、标题、域名、添加时间，以及存在时的用户描述。
3. 内容脚本读取当前页面已渲染的 DOM。
4. 提取 Open Graph、JSON-LD、favicon 和其他元数据。
5. 在克隆的 Document 上识别文章结构，交给 Mozilla Readability。0.8.14 开发分支对缺损结果按需加载本地 Defuddle，禁用联网提取。按[结构检查](docs/article-extraction-0.8.14.md)选择清洗后的候选。手动 URL 由 Service Worker 在已有授权内取回 HTML，经 MessageChannel 交给当前扩展的工作台页面解析，没有接收页面时只保留元数据。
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
  "permissions": ["activeTab", "scripting", "storage", "alarms"]
}
```

`alarms` 用于按本地日历唤醒简报任务，浏览器启动时重建计划并补齐已结束的刊期。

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

设置和请求边界见 [ADR 0008](docs/adr/0008-local-ai.md)。[整理偏好](src/ai/preferences.ts)统一处理默认值、域名匹配和类型限制。任务按最新设置逐条检查，排除时跳过且不增加尝试次数。关闭正文后请求省略 pageText 和 excerpt。只有启用标签生成及复用时才发送最多 100 个候选标签名称。任务变化通过 BroadcastChannel 通知页面重新查询数据库，不广播收藏正文。

AI 整理在允许发送正文时，优先使用完整本地快照文本。按模型上下文的 90% 估算请求空间，计入指令、格式、描述、摘录、候选标签和输出预留。无窗口数据时，按 16,384 Token 加服务预设的推理预留估算。空间不足时在开头、中间、结尾取样并标记省略，仍只发送一次。关闭正文后连摘录一起省略。完整长文可能增加输入费用。此策略不改变快照采集上限和简报发送范围。

[输出预算](src/ai/outputBudget.ts)按实际发送的文本、输出字段、简报篇幅和分批阶段估算，低清截图单独预留图像输入空间。获取模型后保存设置时，按接口与模型 ID 保留目录提供的上下文、输出上限和推理能力。未声明输出上限时使用 32,768 的保护上限，已知上下文还需扣除估算输入。估算不能代替各服务的分词器。

同一浏览器会话内，按接口、模型和任务阶段记录下一次请求的建议额度。明确截断时拒绝半成品，下一次预算最多增加一倍；正常完成但用量达到额度的 85% 时预留 25% 余量。仅在 session 存储散列索引和数值，不保存提示词、图片或回答。预算调整不会自行重发付费请求，连接探测的参数纠错独立处理。

### 7.1 Provider 抽象

业务代码不直接依赖某一家 AI SDK，而是定义可替换接口：

```ts
interface AiProvider {
  analyze(input: AiAnalysisInput): Promise<PageAnalysis>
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

在当前侧栏范围或灵感集内查询。多个标签须同时命中，关键词可跨所选字段匹配。稍后阅读只取未读文章。灵感集名称搜索按集的创建时间筛选。查询实现见 [librarySearch.ts](src/search/librarySearch.ts)，面板草稿与提交行为见[搜索会话](#搜索会话)。

## 9. 状态管理

通用偏好通过 [generalPreferences.ts](src/lib/generalPreferences.ts) 在工作台挂载前从 `chrome.storage.local` 读取。启动时显式链接优先，其次使用已开启的恢复状态，最后使用默认值。单独选择上次位置仅保存范围或灵感集 ID。开启浏览状态恢复后保存排列、排序、关键词及筛选条件，不保存详情或未提交的草稿。后台打开原网页使用 `tabs.create`，不新增权限。

- 业务持久化状态：Dexie。
- Dexie 查询派生状态：`useLiveQuery()`。
- 页面内短期状态：React `useState` / `useReducer`。
- 已生效关键词、搜索字段、范围、收藏时间条件、标签 ID、排序、排列和当前详情项：URL search params，便于返回时恢复上下文；时间使用 `time` 参数，未提交搜索草稿不写 URL。
- 灯箱内部状态：组件内 reducer 管理 `closed | detail | image`，图片缩放和平移不写入持久化状态。

V1 不引入 Redux。如果后续出现大量跨页面临时状态，再评估 Zustand。

## 10. 测试策略

### Vitest

优先覆盖：

- URL 规范化与去重。
- 固定内容类型、星标和灵感集内的组合过滤。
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
6. 搜索、内容类型、星标与灵感集筛选和居中详情灯箱保留当前上下文与滚动位置。
7. 切换侧栏范围后清空临时标签并恢复默认排序。验证旧快捷视图可在设置中一次性迁移为灵感集。
8. 点击卡片非交互区域按偏好打开详情或原网页；标签、星标、外链和更多菜单不会误触父级行为。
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

## 12. 后续实施顺序

按[开发计划](WISPORA-NEXT.md)逐版实施，发布验收见[路线图](ROADMAP.md)。以下是计划中的技术边界。

1. 多选状态按稳定 ID 管理，跨排列复用。批量加入灵感集由 repository 在事务中返回实际新增的归属，撤回只处理本次差量。
2. 当前窗口导入复用 `src/features/import/importSavedUrls.ts`。先验证最小权限与拒绝路径，标签页读取和网站补全分开授权。
3. 快捷搜索先接通工作台，再验证页内展示的隔离性。页面脚本不能接触搜索记录和结果。改变权限模型前记录 ADR。
4. 快速预览复用详情 Modal，阅读进度关联具体快照。访问记录仅来自插件内的主动操作，不读取整份浏览器历史。
5. 新增持久化字段时覆盖旧库升级和备份兼容。所有 AI 发送路径共用发送前的排除检查，包含后台恢复和失败重试。

## 13. 与产品文档的一致性

本方案遵循以下边界：

- 单人、单机、本地优先。
- 交付形式是浏览器扩展，管理界面是扩展内完整网页。
- 一击收藏优先于完成 AI 整理。
- 内容类型固定且互斥，标签表达具体语义，灵感集保存手动归属，筛选只影响当前结果。
- V1 只保存收藏当下的一次正文快照。
- 本地简报不对外发布。V1 不做版本监控、账户、云同步和语义搜索。

## 0.8.5 批量写入与排序

批量操作在 repository 的单个 Dexie 事务内写入，提交后以本次实际变化提供撤回。灵感集可选字段 position、pinPosition、manualItems 分别记录总览位置、固定位置和集内手动排序开关。归属记录的 position 独立表示集内位置。缺省位置的新条目置前。未新增索引，兼容旧数据库和旧 JSON，合并恢复保留本机已有记录。后台打开页面沿用现有扩展 API，无新增权限。

快速收藏的网站长截图复用 activeTab 和 scripting，绑定发起收藏的文档，最多拼接 32 屏。OffscreenCanvas 输出 WebP 长图和顶部预览（宽度最多 800px，高度最多为宽度的 1.5 倍），作为独立 pageShot 随收藏保存在 IndexedDB 并纳入备份，不用于简报 AI。

网站详情通过 withRequestedHostPermissions 申请单站临时访问，在临时标签页的隔离环境运行 capture-site.js。html2canvas-pro 在本地按 DOM 绘制长图，沿用相同的画布上限与预览裁切。跨域媒体可能无法绘制。不会申请全站或调试权限。

### 关注源公开动态

详情点击获取或刷新时复用 `withRequestedHostPermissions` 临时申请主页域名。只读主页和同源 RSS / Atom，不携带凭据，不跟随跳转，限制每次响应 2 MB、整次请求 12 秒。只渲染文本和 HTTP(S) 链接，关闭时中止，动态不入库，不后台轮询。阅读字体和字号随通用偏好保存在本机。

### 详情翻译与阅读位置（0.8.14）

工作台每次只请求一批，发送当前可见块的序号给扩展后台。后台按原文结构定位批次，优先向后处理，再回到开头补齐。已连续完成的批次保存到快照 translation.parts，未连成前缀的批次按原序号保存到 pending。每批校验授权、来源、模型和格式，在同一事务内检查快照与已有译文是否改变。重译成功前保留上次完整结果。缓存不进入备份。暂停或离开详情时请求取消当前网络操作，恢复须由用户触发。

同一次详情会话以收藏 ID 和快照时间区分阅读位置，字体、译文和原文共享块序号与视口偏移。关闭详情清除位置，刷新快照不复用旧位置。
