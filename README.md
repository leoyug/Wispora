# Wispora

<img src="public/assets/brand-lockup.svg" alt="Wispora" width="316" height="80" />

Wispora 是面向设计与开发工作的本地优先灵感库浏览器扩展，用于收藏、整理并重新发现网站、文章与关注源。

支持 Chrome 和 Edge：从当前网页或 URL 添加内容，通过星标、标签、稍后阅读、灵感集与本地全文搜索重新找回收藏，并保留可阅读的正文快照。数据保存在当前浏览器，无需账户或后端；AI 整理可选，未配置 AI 时仍可正常收藏、编辑和搜索。

## 安装 Wispora

[下载 Chrome / Edge 安装包及校验文件](https://github.com/leoyug/Wispora/releases/latest) · [反馈问题](https://github.com/leoyug/Wispora/issues)

1. 下载发布附件 `Wispora-<版本号>-Chrome-Edge.zip`，解压到一个固定目录。GitHub 自动生成的 Source code 压缩包只用于开发。
2. Chrome 打开 `chrome://extensions`，Edge 打开 `edge://extensions`。开启「开发者模式」，选择「加载已解压的扩展程序」，选中包含 `manifest.json` 的目录。
3. 将 Wispora 固定到工具栏。在网页上点击图标收藏，在浏览器内部页面点击图标可打开工作台。

**从 0.8.9 升级前，先在「设置 → 存储与备份」下载完整备份。** 0.8.10 起的备份入口位于「设置 → 数据备份」。解压版需要手动更新。请保留原浏览器配置及安装目录，用新文件替换原目录内容，再到扩展管理页点击重新加载。不要先卸载，卸载会清除本机数据。更换路径可能生成新的扩展 ID，此时可从备份恢复。

## 隐私与权限

在「设置 → 隐私与权限」查看和撤销服务或网站授权。撤销当前 AI 服务的授权会暂停 AI 整理和 AI 简报。收藏、往期简报和密钥会保留。要删除密钥，请前往「提供商」。

关闭「保存搜索历史」会保留已有记录。要删除这些记录，点击「清空搜索历史」。扩展内可离线阅读[中文隐私政策](public/privacy-zh.html)和[英文隐私政策](public/privacy-en.html)。

## 内容简报

在「设置 → 内容简报」选择出刊频率、语言和关注方向。连接 AI 服务后，可预览近期收藏的主题摘要，沿引用打开原收藏。自动生成 AI 简报需单独开启。已保存的期刊可离线阅读。

简报预览会使用符合发送条件的近期收藏。截图分析会向所选服务发送图片，预览、分析和生成封面都可能产生费用。详见[简报说明](docs/design/ai-digest.md)。

### 工作台与收藏

在全局搜索中查找收藏、灵感集和简报。侧栏的「灵感集」打开总览，「已固定」显示常用灵感集。右键点击收藏，选择「标签」即可直接修改。搜索预览优先展示命中词。

从工具栏进入「批量管理」，用 Shift 连选或全选当前结果。通过「显示」切换视图和排序。支持固定灵感集，在手动排序下拖动或按 Alt 加方向键调整位置。

在详情右侧编辑标题、描述、标签和灵感集，左侧预览网站封面、长截图、文章正文或关注源主页。用左右方向键切换收藏。从搜索进入详情，可以浏览全部匹配项，退出时保留搜索条件和位置。

在「设置 → 提供商」选择云端服务或本地 Ollama，分别设置描述、标签和发送范围。单条收藏的 AI 整理预览仅发送内置示例与当前整理要求，可能产生费用。文章详情的翻译使用同一服务。点击「发送并翻译」后，插件只发送已保存的文章标题与可翻译正文文字，跳过图片、代码块和行内代码，可能产生费用。每篇文章在本地快照中缓存最近一种语言的译文和进度，不随备份导出。旧版纯文本译文需重新翻译。暂停后停止发送后续段落，当前请求可能仍会完成。配置见[服务商说明](docs/design/ai-provider-presets.md)。

[版本记录与编号规则](CHANGELOG.md) · [后续开发计划](WISPORA-NEXT.md)

- 在「设置 → 通用」选择启动位置、默认排列和排序、浏览状态恢复以及卡片与网页的打开方式。
- 在「设置 → 更新日志」或「关于 → 查看更新日志」离线浏览各版本的变化。
- 收藏库支持直接移除筛选条件。发布门禁见 [ROADMAP.md](ROADMAP.md)。

## 开发计划

正式版通过 GitHub Releases 分发，商店上架独立安排。请通过 GitHub Issues 反馈问题，避免附上私人链接、备份、网页快照或密钥。

## 项目文档

- **接手开发**　[当前交接](HANDOFF.md) · [分版本任务与验收](WISPORA-NEXT.md) · [阶段目标与发布门禁](ROADMAP.md)
- **核对产品行为**　[用户故事与验收标准](PRODUCT.md) · [领域术语](CONTEXT.md)
- **实现功能**　[设计规范](DESIGN.md) · [技术架构](TECH-STACK.md) · [架构决策](docs/adr/)
- **追溯版本**　[更新日志与编号对照](CHANGELOG.md) · [历史开发与验收记录](docs/history/roadmap.md)

## 本地开发

```bash
pnpm install
pnpm dev
```

开发环境默认使用空的本地收藏库。如需显式导入演示数据，打开 `dashboard.html?seed=demo`；生产构建不会触发该种子逻辑。收藏项、标签、灵感集和后台任务保存在浏览器 IndexedDB 中。

开发服务器启动浏览器后，打开任意 `http://` 或 `https://` 页面，点击工具栏中的 Wispora 图标即可在网页右上角打开快速收藏面板。扩展会保存页面元数据、经过清理的正文快照和可用封面；手工添加的链接会先保存为待补全，不会申请全站访问权限。浏览器内部页面等禁止脚本注入的页面会改为打开收藏库。

Dashboard 搜索覆盖标题、描述、域名、标签与正文快照。打开收藏项详情后，可阅读本地快照，编辑标题、描述、标签和封面，或删除收藏项；标签的重命名、合并和删除位于“设置 → 管理标签”。搜索、范围、标签、排序、排列和当前详情会同步到地址栏，刷新后可恢复。

## 本地图片与存储

从 0.8.11 起，在「设置 → 数据管理」查看存储占用、调整预览缓存上限，或进入「管理图片」查找、预览和批量下载图片。相同图片只保存一份，移除前请检查所有使用位置。清理预览缓存会保留原图、正文和笔记。

从旧版升级后，扩展会在后台分批迁移图片，中断后可继续。详见[0.8.11 验收记录](docs/performance-0.8.11.md)。

## 0.8.14 · 网站封面、详情 AI 工具与阅读体验

- **文章阅读与通知** 中英文正文可分别设置字体，支持导入本地字体和放大图片。代码块可单独开启自动换行，复制时保留原始格式。操作通知会随深浅主题切换。
- **文章采集** 改进长文、作者主页和懒加载图片的提取。重新获取失败或检测到正文缺损时，保留原快照和译文。
- **智能整理** 在收藏详情中生成描述和标签，保留手动编辑的内容。
- **AI 翻译** 优先翻译正在阅读的段落，逐批显示译文，保留图片、链接和代码。可在详情面板切换原文与译文，或从上次保存的进度继续。
- **网站封面** 为单个网站选择截图、页面 OG 图或上传图片后，工作台和详情都会记住你的选择。选择「默认」可恢复全局设置。
- **网页长截图** 修复部分网站从详情自动截图后，首屏以下内容变黑的问题。切换截图和封面时，当前画面会保留到新画面就绪。切回截图可继续从刚才的位置浏览。
- **菜单高亮** 在下拉列表和操作菜单中移动指针时，高亮背景会跟随移动，勾选标记保留在已选项上。

## 0.8.12 · 批量收藏标签页

从「添加 → 当前窗口标签页」选择网页，保存到灵感集后可以在当前或新窗口中恢复顺序和分组。读取时临时申请标签页与分组权限，拒绝后可粘贴网址。分组恢复需要分组权限，拒绝后仍可打开网页。完成后释放本次申请的权限，原窗口保持打开。

## 本地备份与恢复

在「设置 → 数据备份」点击「下载备份」保存完整 ZIP，包含收藏（含归档）、标签、灵感集及其关联、封面图片、网页长截图、网页正文、内容简报和常用偏好。默认每月在有变化时提醒，也可更改频率或关闭提醒。

也可以仅备份收藏信息或自选范围。每次下载一个文件，启用密码保护后格式为 WSP。请单独保管密码，遗忘后无法恢复。

恢复时选择 ZIP、WSP 或旧版 JSON，旧分卷需要一次选齐，核对预览后点击「确认恢复」。重复收藏会跳过，已有修改会保留，缺少的灵感集关联会补齐。备份包含私人内容，请妥善保管。

AI API Key 和 Provider 设置不包含在备份中；迁移到新的浏览器配置文件后需要重新配置 AI。建议在升级、卸载或更换设备前先导出备份，并妥善保存多个历史副本。

运行完整质量检查：

```bash
pnpm check
```

发布前运行 `pnpm check:release`，包含大样本测试、Chrome 和 Edge 隔离构建、版本与权限检查。输出位于 `.output/check`，不会覆盖开发扩展。真实浏览器验收另见[候选版回归记录](docs/release-0.8.14.md)。

## 开源致谢 / Credits

### Built with

[WXT](https://wxt.dev/) · [React](https://react.dev/) · [TypeScript](https://www.typescriptlang.org/) · [Tailwind CSS](https://tailwindcss.com/) · [Dexie](https://dexie.org/) · [MiniSearch](https://github.com/lucaong/minisearch) · [Readability](https://github.com/mozilla/readability) · [DOMPurify](https://github.com/cure53/DOMPurify) · [Shiki](https://shiki.style/)

### UI & Interactions

[Intent UI](https://intentui.com/) · [Rare UI](https://rareui.com/) · [Sonner](https://sonner.emilkowal.ski/) · [Cube Motion](https://www.npmjs.com/package/cube-motion)

### Design Inspiration

[Interfere](https://design.interfere.com/shadows/) · [DEX 周刊](https://quaily.com/dingyi) · [Poche Digest](https://poche.app/digest) · [Dive Club](https://dive-club.beehiiv.com/)

### Icons & Typography

[Simple Icons](https://simpleicons.org/) · [Lobe Icons](https://github.com/lobehub/lobe-icons) · [Kubai Icons](https://www.npmjs.com/package/kubai-icons-react) · [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) · [DINish](https://fontsource.org/fonts/dinish)

### 许可 / Licenses

Wispora 使用 [MIT 许可证](LICENSE)。[品牌资产和设计来源](docs/brand-assets.md) · [0.8.10 发布验收](docs/release-0.8.10.md)

Toast 组件改编自 [Rare UI](https://rareui.com)，Copyright © 2026 Swami Malode，许可见 [Rare UI license](docs/licenses/rare-ui.txt)。
