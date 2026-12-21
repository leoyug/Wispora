# Wispora 0.8.9 首发验收

2026-12-21 · [GitHub Releases](https://github.com/leoyug/Wispora/releases/tag/wispora-v0.8.9) · Chrome 与 Edge 解压安装。首发使用现有核心功能，无新增权限。安装、更新与备份说明见 [README](../README.md)。

## 构建与分发

- 产品版本及 `version_name` 为 0.8.9，清单升级号为 1.0.8.9。标签按仓库规则使用 `wispora-v0.8.9`。
- 从干净源码执行 `pnpm install --frozen-lockfile` 和 `pnpm check`，类型检查、42 个文件共 363 项测试及生产构建通过。干净构建与工作区构建逐文件一致。另执行 `WISPORA_CHECK_BUILD=1 pnpm exec wxt build -b edge`，与 Chrome 输出一致。
- 从生产目录移除未引用的 Waybloom 标志草稿，补入项目、字体、Rare UI 和运行时依赖的许可文本。扩展清单位于 ZIP 根目录，附带独立的 SHA-256 校验文件。
- `Wispora-0.8.9-Chrome-Edge.zip` SHA-256 为 `e30302824a81f4ca85db7c4c324f8acc034c85e39f3f109a6587e96e3f75a49e`。

## 覆盖范围

| 场景 | 验证方法 |
| --- | --- |
| 安装及升级 | Playwright 独立持久化配置，加载发布 ZIP 解压目录。在原路径从 0.8.8 替换至 0.8.9，检查清单版本、扩展 ID 和数据库版本，重启后比较合成收藏、星标、标签、快照、封面、灵感集和归属 |
| 恢复与隐私 | 在全新配置恢复旧版 ZIP，再导出并恢复新版 ZIP。核对重复导入、取消、损坏文件、密钥排除与双语隐私链接 |
| 离线工作台 | 阻止外部站点解析，模拟拒绝补全权限，关闭 AI 时手动添加、编辑标题、刷新、搜索并跨页面清空历史。启用减少动态效果并用键盘操作开关与标题 |
| 旧版迁移和并发 | [0.8.5、0.8.7、0.8.8 到 0.8.9 的升级、旧 JSON、备份回滚与并发测试](beta-p0-acceptance.md) |
| AI 与简报 | [简报专项](digest-acceptance-0.8.8.md)和[授权撤销、服务失败及重启记录](privacy-acceptance-0.8.9.md)；本次未调用付费模型 |

## 边界

本次不经邀请内测或公开 Beta。公开反馈通过 Issues 收集。未测商店分发、长期使用指标或完整辅助技术兼容性。原生拒绝授权与并发撤权后的同域重授权仅有部分原生测试和模拟回归覆盖。解压版需手动更新，升级前务必备份，不要先卸载。
