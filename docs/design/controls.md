# 共享控件

[返回设计规范索引](../../DESIGN.md#规范索引)

## 按钮

- 共享 `Button` 按操作的视觉权重选用变体。与提交按钮并列的常规「取消」、以及「返回」「关闭」等退出操作默认使用 `ghost`，让提交操作保持清晰。需要在静止状态下就容易发现的次级操作使用带描边的 `secondary`，例如收藏项详情的「编辑」。当用户需要认真权衡两项操作时，也可用描边提高次级选项的可见性。
- 带阴影的次级按钮与无阴影的轻填充按钮共用 `button-soft` 和 `button-soft-hover` 背景。胶囊标签页轨道使用次级表面色与表面描边，未选中项悬停叠加 `surface-hover`，深色选中项使用 `surface-selected`。
- 共享 `Button` 的基础字重为 400。详情的「编辑」等 `secondary` 按钮、工作台工具栏触发器和详情星标按钮均使用 400 字重。
- `Button` 的 `contrast` variant 使用 `ink` 背景与 `surface` 文字，悬停背景使用 `text`，用于搜索等表面上的高对比提交操作；沿用共享按钮的焦点、禁用和按压状态。不得在页面内重新拼装这一外观。
- `Button` 的 `preset` variant 默认使用 `surface-subtle` 表面、`ink` 文字和图标，以及 `1px` 的 `border-strong` 描边；悬停表面使用 `surface-muted`。字号为 `14px`，沿用共享按钮的 `400` 字重。当前态和展开态使用 `accent-soft / accent-ink`，描边设为透明。搜索顶部筛选入口的展开态文字和图标使用 `search-filter-text`。字段选择由 ToggleGroup 承担。键盘可见焦点使用 `accent-ink` 的 `2px` 外框，偏移 `2px`。
共享 `Button ghost` 的悬停背景使用 `background-ghost-hover`，浅色引用 `neutral-100`，深色引用 `neutral-800`。

## 输入与标签

- 单行文字输入、多行文本和标签输入统一通过 `--border-width-half` 和 `--color-border-surface` 绘制 0.5px 内描边。浅色描边引用 Neutral 200，默认底色 `--color-background-surface` 引用 Neutral 100，悬停底色 `--color-background-field` 引用 Neutral 25。深色描边引用 Neutral 800，默认底色引用 Neutral 900，未聚焦时悬停使用 `--color-background-field-hover`（Neutral 800）。单行、多行与标签输入的内容文字使用 `--text-body`（14px），字段标题使用 `--text-control`（13px）与 400 字重。快速收藏浮层沿用同一排版，分段选项与默认尺寸按钮使用共享的 14px / 400。内容文字未聚焦时使用 `--color-content-secondary`，聚焦时使用 `--color-content-primary`。输入框聚焦时使用 `--color-background-field`，浅色引用 Neutral 25，深色引用 Neutral 900。禁用文字输入保留默认底色。设置标签搜索常驻，默认以 `--shadow-control-raised` 绘制控件边缘，悬停切换为 `--shadow-floating`，两种状态均使用 `--color-background-field`。上述控件与筛选搜索框在鼠标点击和键盘聚焦时共用同一焦点轮廓：`--color-border-focus` 绘制贴边的 1px 描边，偏移为 0，外侧使用 `--color-action-primary-tint-hover` 绘制 3px 光晕。标签下拉建议在悬停或键盘高亮时使用 `--color-background-ghost-hover`，浅色引用 Neutral 100，深色引用 Neutral 800。
- 工作台已选标签与搜索结果条件共用可移除 Badge 的键盘焦点、移除图标悬停和按下状态。收藏库、灵感集和简报的整页空状态共用标题、说明、图标与操作区。
- 内容标签与已生效条件通过共享 Badge 渲染，默认不显示 `#`；搜索的标签候选与对应条件按用户指示显示 `#`，候选用 FacetFilter inline，条件用 Badge choice。强调标签使用 `tag-text` 300 字重文字与 `tag-surface` 背景；卡片和详情列表中的内容标签使用 `neutral` variant，标签之间保持 `8px` 间距。侧栏选中项使用 `sidebar-active` 中性灰背景，亮色模式下悬停也复用此背景；图标、文字保持深灰，数量使用次级灰。首页与设置页导航项统一为 `36px` 最小高度，组内选项间距为 `2px`，选项与侧栏两侧边缘的留白统一为 `10px`；分组间保持 `16px` 间距。收藏库与底部导航复用相同选项高度，窄屏设置导航也遵循同一高度和 `2px` 间距。
- 单行、多行与标签输入在有内容时，失焦后继续使用 `--color-background-field`。清空内容并移开焦点和鼠标后恢复 `--color-background-surface`。AI 设置的 Endpoint 与 API Key 失焦后沿用默认底色，浅色引用 Neutral 100。

## 选择与反馈

- 添加方式、简报频率与快速收藏的内容类型共用单选分段控件。轨道沿用输入控件的 `--radius-control` 和 `--corner-shape-smooth`，选中滑块及焦点轮廓继承同一曲线，内圆角半径为轨道半径减去 3px 内边距。轨道使用 `--color-background-segmented-track`，浅色引用 Neutral 100，深色引用 Neutral 800。选中滑块使用 `--color-background-surface-panel`，浅色引用 Neutral 25，深色引用 Neutral 900。滑块使用 `--shadow-base-control-drop` 投影，省去描边。未选项悬停使用 `--color-content-primary`，浅色引用 Neutral 900，深色引用 Neutral 50。选项切换使用 `--duration-fast`（250ms）和 `--ease-smooth-out` 平移滑块，减少动态效果时即时切换。
- 全局成功、信息、警告、错误与等待状态分别统一使用绿、蓝、橙、红、黄五组语义 token，状态文字与反馈表面共用同一套色彩，不在组件内创建近似状态色。所有 Toast 统一由共享 `Toast` API 渲染，卡片改编自 [Rare UI Toast](https://rareui.com)，堆叠、测量与滑动关闭使用 Sonner。保持顶部居中、440px 最大宽度；卡片采用 21px 平滑圆角、10px 内边距，状态图标为 32px 平滑圆角容器，搭配 22px 图形及成对的反馈前景与底色。图形首帧完整可见，底板和图形一起从 92% 放大到原尺寸，持续 160ms，减少动态效果时静止。通用图形使用 Kubai Line，所有表面与状态使用既有 P3 语义 token。标题使用 ink／14px／400，描述使用 muted／13px；操作按钮使用中性圆角底色 background-field-hover，悬停时混入 8% content-primary。最新通知位于前方，最多显示三层，后方卡片缩小并隐藏正文；悬停或键盘聚焦时按真实高度展开，折叠或不可见的后方通知不进入键盘顺序。默认 4 秒、带操作 7 秒，悬停、聚焦与后台页面暂停剩余计时，持续型通知不自动消失。关闭按钮在悬停或聚焦时显示，加载中和触屏常驻；触屏可滑动关闭。保留 Alt+T 进入通知、Escape 关闭与输入框以外的 ⌘Z／Ctrl+Z 撤回；异步更新使用同一 ID，不复活已关闭通知。reduced-motion 下禁用堆叠位移补间、图标缩放与旋转。预览包含所有状态、异步更新、撤回、三条堆叠与清空操作。
- 二元启用状态统一复用从 Intent UI registry 复制并定制的共享 `Switch`，不得用 checkbox 或 radio 的外观代替；必须选择一个值的互斥表单选项复用 Intent UI `RadioGroup`，搜索中可取消的类型与时间选择复用 `ToggleGroup` 单选。共享控件覆盖选中、未选、键盘焦点与禁用状态，并只引用语义 token。
- 需要复选框形态的多项独立选择复用共享 `CheckboxGroup / CheckboxField / Checkbox`，保留当前 Intent UI registry 的 Group → Field → Button 分层、slot 与受控值；搜索字段改用 ToggleGroup 多选。`Checkbox` 与工作台 `FacetFilter` 默认浮层形式共用 `CheckboxIndicator`，从既有标签筛选提取原有勾线路径、`16px` 形状与 `radius-tag` 圆角；行背景、布局与数量仍由各组件负责。未选边界使用 `border-strong`，背景使用 `--color-background-surface-secondary`（浅色 Neutral 50，深色 Neutral 900）；选中与部分选中边界和实心背景均使用 `brand`，勾选或横线使用固定白色 `checkbox-mark`。保留既有描边勾线动画：盒面 `150ms`、绘制 `350ms`、零延迟、取消勾选 `150ms`，曲线 `cubic-bezier(.22,1,.36,1)`；reduced-motion 下取消过渡。键盘可见焦点使用 `accent-ink` 的 `2px` 外框，偏移 `2px`；错误态使用 `danger`。设计系统预览覆盖受控多选、原生部分选中、禁用与错误状态及 `checkbox-mark` 色块，搜索胶囊另行展示。
- 当前复选外观以用户明确指定的灰边、实心橙框与白色勾线为准，不沿用此前深色勾线或高对比选中边界的方向，也不声明白色勾线满足 `3:1`。当前截图及保留原动画的验证见[复选框校正记录](command-search-checkbox-2026-10-28.md)；此前 `6.22:1` 等颜色采样只保留为[视觉细化记录](command-search-visual-2026-10-28.md)中的历史事实。

## 弹窗与菜单

- 可滚动的表单与设置 Modal 统一冻结顶部标题栏；存在提交操作时同时冻结底部按钮栏，只有中间正文滚动。标题、说明、关闭按钮、取消与主操作始终可见；固定栏使用 `surface` 实色表面和分隔线，避免滚动内容从其下方透出。没有提交操作的设置列表和标签管理不添加空底栏。
- 添加标签与加入灵感集共用 TagInput。弹窗内采用 inline 模式，候选列表与输入框等宽，间隔 6px，独立滚动且不遮住操作栏。快速收藏使用相同的候选样式，在视口空间不足时调整高度或方向。详情与筛选共用 FacetFilterOption、固定搜索框与可滚动选项区。回车确认当前候选，点击提交也会处理输入中的名称。灵感集按 ID 区分，支持选择多个已有集并新建一个集，批量操作中已全部加入的集不可移除。
- 普通搜索复用 `CompactSearchField`，保留底层 `SearchField / SearchInput` 供 Command Menu 编排；标签输入中的可移除标签复用 `Badge`。按钮触发菜单与右键菜单共用 `MenuSurface / MenuItem` 的状态样式和键盘行为，定位仍由各自容器负责。
