# Wispora

<img src="public/assets/brand-lockup.svg" alt="Wispora" width="316" height="80" />

Wispora 是面向设计与开发工作的本地优先灵感库浏览器扩展，用于收藏、整理并重新发现网站、文章与关注源。

支持 Chrome 和 Edge：从当前网页或 URL 添加内容，通过星标、标签、稍后阅读、灵感集与本地全文搜索重新找回收藏，并保留可阅读的正文快照。数据保存在当前浏览器，无需账户或后端；AI 整理可选，未配置 AI 时仍可正常收藏、编辑和搜索。

代码仓库：[leoyug/Wispora](https://github.com/leoyug/Wispora)。

品牌图标、组合标志与字标来自用户确认的 [Figma 品牌稿](https://www.figma.com/design/EJx5RlgQ910DaORAGylmne/Wispora?node-id=6456-52898)，导出与兼容说明见 [品牌资产](docs/brand-assets.md)。

## 品牌更新：Wispora

- 统一工作台、收藏浮层、关于页、简报和扩展入口的名称、Logo、字标与图标。
- 使用 Figma 原始矢量资产，保留 Display-P3 品牌橙与字标轮廓。
- 保留原有收藏库和设置，继续支持旧备份导入；新导出文件使用 Wispora 名称。

## 当前代码版本 0.8.3

在「设置 → AI 助手」选择云端服务或本地 Ollama，分别设置描述、标签和发送范围。预览仅发送内置示例与当前整理要求，可能产生费用。配置见[服务商说明](docs/design/ai-provider-presets.md)。

[版本记录与编号规则](CHANGELOG.md) · [后续开发计划](WISPORA-NEXT.md)

- 在「设置 → 通用」选择启动位置、默认排列和排序、浏览状态恢复以及卡片与网页的打开方式。
- 在「设置 → 更新日志」或「关于 → 查看更新日志」离线浏览各版本的变化。
- 收藏库支持直接移除筛选条件。发布门禁见 [ROADMAP.md](ROADMAP.md)。

## 开发计划

下一步计划在 0.8.4 支持批量选择与操作，随后完善灵感集管理。两个候选核心模块是浏览器标签页管理（0.9.0）和全局快速搜索（0.10.0）。详见[分版本任务与验收](WISPORA-NEXT.md)。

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

## 本地备份与恢复

在 Dashboard 的“设置 → 备份与恢复”中下载 JSON 备份文件。备份包含收藏项（包括归档项）、标签、正文快照、用户封面、灵感集、归属关系及后台任务；文件保存在你选择的本地位置，不会上传到 Wispora。恢复时先选择文件并核对数量，再点击“确认合并恢复”。相同内容类型和规范化网址的已有收藏项会跳过，现有内容不会被覆盖或清空；被跳过的收藏仍会补上备份里的灵感集归属。备份文件包含私人收藏与网页正文，请妥善保管。

AI API Key 和 Provider 设置不包含在备份中；迁移到新的浏览器配置文件后需要重新配置 AI。建议在升级、卸载或更换设备前先导出备份，并妥善保存多个历史副本。

运行完整质量检查：

```bash
pnpm check
```

## 开源致谢 / Credits

Toast 组件改编自 [Rare UI](https://rareui.com)，Copyright © 2026 Swami Malode，许可见 [Rare UI license](docs/licenses/rare-ui.txt)。
