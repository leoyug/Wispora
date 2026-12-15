# 工作台体验修正

日期：2026-12-16。范围是 0.8.5 验收后的四项界面修正，已包含在 `eb768c9`。不进入 0.9.0。

## 改动

### 工具栏图标

批量管理和「显示」按钮的闭合图标改为 Remix Icon，尺寸 16，`aria-hidden`。菜单里的布局缩略图仍是原来的 CSS 预览，没有换成这些字形。

| 位置 | Remix 名称 | 组件 |
| --- | --- | --- |
| 批量管理 | `checkbox-multiple-line` | `RiCheckboxMultipleLine` |
| 显示按钮，当前为列表 | `list-check-2` | `RiListCheck2` |
| 显示按钮，当前为紧凑列表 | `list-check` | `RiListCheck` |
| 显示按钮，当前为卡片 | `function-line` | `RiFunctionLine` |

对照依据是附件 SVG 与 `@remixicon/react` 的路径数据一致。口头列出的顺序是 list-check、list-check-2、function-line、checkbox-multiple-line；附件顺序是批量管理、列表、紧凑列表、卡片。落地按附件顺序。若列表和紧凑列表需要对调，只换 `layoutIcons` 里这两项。

### 列表自动封面

网站列表项不再要求已有 OG 图或封面 blob。普通列表里网站一律渲染 `CoverArt`，没有真实封面时走与卡片相同的自动封面。文章列表、关注源 64px 头像、紧凑列表保持原样。

### 列表封面描边

封面槽 `128×72`，窄屏仍为 `112×63`。描边从封面元素上的 `0.5px solid var(--color-border-media)` 改为槽上的 `::after` 内阴影：宽度 `--border-width-half`，颜色 `--color-border-elevated`。浅色是 Neutral 950 的 7%，深色是 Neutral 25 的 7%。内阴影放在伪元素上，避免被绝对定位的封面盖住。

### 提示图标动画

卡片仍是 21px 平滑圆角，图标槽仍是 32px 平滑圆角。色块和字形拆开：

- `.toast-icon-pop` 只缩放色块，从 0.72 到 1，280ms，曲线 `cubic-bezier(0.22, 1.15, 0.36, 1)`。色块颜色用 `--toast-icon-surface`，不再铺在会一起缩放的外层上。
- 勾和叉留在固定尺寸的 `.toast-glyph` 上描线。勾的 `stroke-dasharray` 为 22，叉为 18，对应 viewBox 24 里的实际路径长度。已去掉 `pathLength={1}`。
- 减少动态效果时，色块缩放、描线、旋转和加载旋转都关闭。

## 问题

### 列表里看不到自动封面

普通列表原先只在 `item.cover.image` 或 `item.cover.blob` 存在时渲染封面槽。自动封面是 `CoverArt` 内部按条目生成的，没有真实图时列表根本不挂这个组件，所以槽是空的。卡片没有这层判断，因此同一条网站在卡片里有封面、在列表里没有。

### 列表封面描边过实

原描边使用不透明的 `--color-border-media`。需要的是 0.5px、带不透明度的表面描边，语义变量是 `--color-border-elevated`，线宽是 `--border-width-half`。

### 提示图标动画卡顿

可见的卡顿来自图标内部，不是卡片圆角。

原先色块缩放和笔画描线叠在同一棵子树上。缩放每改一帧尺寸，描线都要按新尺寸重画，勾和叉就会一顿一顿。`pathLength={1}` 配合 `stroke-dasharray: 1` 时，Chrome 对这段虚线的插值也会跳。旧缩放关键帧还在 65% 停在 1.03，再用 ease-out 回到 1，速度在这里拐一下。

处理时曾把卡片平滑圆角换成普通圆角，并把测量圆角的 ResizeObserver 拿掉。那一步对图标卡顿没有作用，已经改回 21px 卡片圆角和 32px 图标槽圆角。

### 图标曾被手绘，扩展也一度没有更新

四张参考图先被当成需要重绘的截图，做过一套手绘 SVG，随后删除。它们是 Remix Icon 的字形：`list-check`、`list-check-2`、`function-line`、`checkbox-multiple-line`。

在沙箱里跑的 `pnpm dev` 收不到文件变化，`.output/chrome-mv3` 不会重建，所以源码改了、已打开的 Wispora 仍是旧界面。开发服务器需要在沙箱外运行，改完后刷新扩展页；HTML 或模块关系变了时再重新加载扩展。

## 代码位置

- `src/components/inspiration/LibraryLayoutSelect.tsx`
- `src/features/library/LibraryPage.tsx`
- `src/components/inspiration/InspirationListItem.tsx`
- `src/components/ui/RareToast.tsx`
- `src/design-system/styles.css`
- `docs/design/library.md`
- `docs/design/workbench.md`
