# 内容简报 V3 样式

在 [digest-tokens.css](digest-tokens.css) 调整简报变量。[paper-colors.css](paper-colors.css) 负责配色应用，[paper.css](paper.css) 负责排版和交互，[issue-list.css](issue-list.css) 负责列表。列表与详情复用 [masthead.css](masthead.css)。语言菜单通过浮层挂载，单独限定在含有 `.paper-languages` 的菜单。不要把简报变量注册到全局色板。

## 颜色

下表省略变量前缀 `--digest-`。以 Display-P3 声明为准，表内为 sRGB 回退或参考值。

| 角色 | 浅色 | 深色 | 用途 |
|---|---|---|---|
| canvas | #F5F3EE | #171716 | 阅读背景 |
| paper | #FFFDF8 | #242321 | 纸面与语言浮层 |
| ink | #4F483F | #EFE8DE | 刊头、标题、正文 |
| lead | #6F6A61 | #C7BFB4 | 导读、双线 |
| meta | #8A7D6C | #BCB2A6 | 期号、日期、图注 |
| nav | #736E67 | #BBB4AC | 目录与侧栏操作 |
| rule | #4F483F 20% | #F2E3D1 22% | 分组分隔线 |
| menu-hover | ink 6% | ink 8% | 叠在 paper 上，语言选项悬停和键盘焦点共用，勾号表示选中 |

## 文字与布局

| 变量或选择器 | 规则 |
|---|---|
| font-title | 主标题 500，36–56px，行高 1.15，均衡换行 |
| font-body | 中文正文 400，16/28px。英文正文沿用 Digest Inter 16px，行高 1.55 |
| font-lead | 中文导读 400，14/24px。英文导读 16/25px |
| font-caption | 辅助信息 400，13/20px。期号行优先使用 Space Grotesk |
| column、lead-width | 桌面正文 640px，导读最多 580px。宽度小于 1180px 或高度不超过 490px 时切换圆环目录 |
| image-radius | 封面和正文图沿用媒体圆角，描边继承裁切曲线。放大时使用 `--radius-16`，封面只在预览外层裁切，内部图片铺满容器 |
| arrow-duration | 返回与回到顶部的箭头悬停向对应方向移动 3px，180ms。减少动态效果时停用 |
| .digest-edition-copy | 往期卡片文字区基准高度 198px，顶距 12px，底部信息上内边距 4px |
