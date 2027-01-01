import { expect, it } from "vitest";
import { toastIcon } from "./toastIcons";

it("resolves bilingual notifications including variable values", () => {
  const examples = [
    ["操作失败，请重试", "Action failed. Try again.", "OctagonX"],
    ["链接已复制", "Link copied", "ClipboardCheck"],
    ["复制链接失败", "Could not copy link", "ClipboardX"],
    ["修改已保存", "Changes saved", "CircleCheck"],
    ["已归档收藏项", "Item archived", "Archive"],
    ["已删除收藏项", "Item deleted", "Trash"],
    ["保存失败，请稍后重试。", "Could not save. Please try again later.", "OctagonX"],
    ["该收藏项已不可用", "This saved item is no longer available", "TriangleAlert"],
    ["未能更新阅读状态，请重试。", "Could not update reading status. Try again.", "OctagonX"],
    ["已取消归档", "Item restored", "ArchiveX"],
    ["已添加收藏项", "Item added", "BookmarkCheck"],
    ["复制代码失败", "Could not copy code", "ClipboardX"],
    ["已标为已读", "Marked as read", "BookCheck"],
    ["已标为未读", "Marked as unread", "BookOpen"],
    ["已标为星标", "Starred", "Star"],
    ["已取消星标", "Unstarred", "Star"],
    ["已删除 12 项收藏", "Deleted items: 12", "Trash"],
    ["已归档 12 项收藏", "Archived items: 12", "Archive"],
    ["已移出灵感集", "Removed from collection", "FolderOutput"],
    ["已移除标签", "Tag removed", "Tag"],
    [
      "打开灵感集菜单，选择「固定到侧栏」，就能在侧栏快速访问。",
      "Choose “Pin to sidebar” from a collection’s menu for quick access.",
      "Info",
    ],
    ["灵感集已创建", "Collection created", "FolderCheck"],
    ["灵感集已重命名", "Collection renamed", "FolderCheck"],
    ["灵感集已删除，收藏项仍在收藏库", "Collection deleted. Items remain in the library", "FolderX"],
    ["已更新灵感集", "Collections updated", "FolderCheck"],
    ["已加入当前灵感集", "Added to this collection", "FolderInput"],
    ["已从灵感集移除", "Removed from collection", "FolderOutput"],
    ["请选择或输入标签", "Select or enter a tag", "TriangleAlert"],
    ["已存为灵感集“设计参考”", "Saved as collection “Design”", "FolderCheck"],
    ["未能保存灵感集，请重试。", "Could not save the collection. Try again.", "OctagonX"],
    ["已跳过快捷视图“设计参考”", "Skipped saved view “Design”", "Info"],
    ["已跳过快捷视图", "Saved view skipped", "Info"],
    ["标签已合并", "Tags merged", "CircleCheck"],
    ["标签已保存", "Tag saved", "CircleCheck"],
    ["标签已删除", "Tag deleted", "Trash"],
    ["已从灵感集移出 12 项收藏", "Removed from collection: 12", "FolderOutput"],
    ["已为 12 项收藏添加标签", "Tagged items: 12", "Tag"],
    ["未获网站授权，已保留原封面", "Site access denied. Your cover is unchanged.", "TriangleAlert"],
    ["未找到页面 OG 图，已保留原封面", "No OG image found. Your cover is unchanged.", "TriangleAlert"],
    ["无法读取页面 OG 图，已保留原封面", "Couldn’t load the OG image. Your cover is unchanged.", "OctagonX"],
    ["未能完成长截图，已保留原封面", "Full-page capture didn’t finish. Your cover is unchanged.", "OctagonX"],
    [
      "截图失败，请重新选择「网站截图」后在原网页点击 Wispora 图标",
      "Capture failed. Start again and click Wispora on the original site.",
      "OctagonX",
    ],
    ["请选择图片文件", "Choose an image file.", "TriangleAlert"],
    ["图片加载失败", "Image unavailable", "OctagonX"],
    ["文章封面已更新", "Article cover updated", "CircleCheck"],
    ["内容类型已更改，AI 整理已重新排队", "Content type changed. AI organization has been queued again.", "Info"],
    ["已打开 9 / 10 个页面", "Opened 9 of 10 pages", "TriangleAlert"],
    ["已提交 AI 整理", "AI organization queued", "Sparkles"],
    ["重试 AI 任务失败", "Could not retry AI tasks", "OctagonX"],
    ["已添加 12 个收藏项", "Items added: 12", "CircleCheck"],
    ["新增 8，已有 2，失败 1", "8 added, 2 already saved, 1 failed", "Info"],
    ["AI 设置已保存", "AI settings saved", "CircleCheck"],
    ["新增 8 项，已有 2 项", "Added: 8 · Already in collections: 2", "FolderInput"],
    ["已清理图片缓存", "Image cache cleared", "BroomSparkles"],
    ["未能更新图片缓存，请重试。", "Couldn’t update the image cache. Try again.", "OctagonX"],
    [
      "收藏库已合并，偏好设置未能恢复。请检查本机设置。",
      "Library merged, but preferences could not be restored. Check your local settings.",
      "TriangleAlert",
    ],
    ["已恢复 8 条收藏，新增 3 个灵感集。", "Restored items: 8. New collections: 3.", "CircleCheck"],
    ["备份已合并。", "Backup merged.", "CircleCheck"],
    ["已开始下载图片", "Image download started", "Download"],
    ["已开始下载 12 张图片", "Download started for 12 images", "Download"],
    ["已移除 1 张图片，释放 24 MB", "Removed 1 image and freed 24 MB", "Trash"],
    ["已移除 12 张图片，释放 24 MB", "Removed 12 images and freed 24 MB", "Trash"],
    ["导出失败，请重试。", "Export failed. Try again.", "OctagonX"],
    ["已撤销 example.com 的访问权限", "Access to example.com revoked", "Info"],
    ["未能保存按钮样式，请重试。", "Couldn’t save the button style. Try again.", "OctagonX"],
    ["已经是最新版本", "You're up to date", "Info"],
    [
      "发现新版本 v0.8.14，请关闭扩展页面等待浏览器更新。",
      "Version 0.8.14 is available. Close extension pages to let the browser install it.",
      "Info",
    ],
    [
      "发现新版本，请关闭扩展页面等待浏览器更新。",
      "An update is available. Close extension pages to let the browser install it.",
      "Info",
    ],
    ["请在已安装的浏览器扩展中检查更新。", "Check for updates in the installed browser extension.", "Info"],
    [
      "暂时无法确认是否有更新，请稍后再试。",
      "The update status is temporarily unavailable. Try again later.",
      "TriangleAlert",
    ],
    ["检查更新失败，请稍后重试。", "Update check failed. Try again later.", "OctagonX"],
    ["撤回失败", "Could not undo changes", "OctagonX"],
    ["撤回失败，请稍后重试", "Could not undo. Try again later.", "OctagonX"],
    ["已撤回归档", "Archiving undone", "RotateCcw"],
    ["已恢复归档", "Archive restored", "RotateCcw"],
    ["撤回归档失败，请稍后重试", "Could not undo archiving. Try again later.", "OctagonX"],
    ["已撤回删除", "Deletion undone", "RotateCcw"],
    ["撤回失败：收藏项已存在", "Could not undo: the item already exists", "OctagonX"],
    ["已撤回添加", "Add undone", "RotateCcw"],
    ["已撤回批量添加", "Batch add undone", "RotateCcw"],
    ["撤回添加失败，请稍后重试", "Could not undo adding. Try again later.", "OctagonX"],
    ["撤回取消归档失败，请稍后重试", "Could not undo restoration. Try again later.", "OctagonX"],
  ] as const;
  expect(examples).toHaveLength(82);
  for (const [zh, en, name] of examples) {
    const tone = toastIcon(zh, "neutral").tone;
    expect(toastIcon(en, "neutral").tone, en).toBe(tone);
    expect(toastIcon(zh, "neutral").name, zh).toBe(name);
    expect(toastIcon(en, "neutral").name, en).toBe(name);
  }
  expect(toastIcon("Access to foo.test revoked", "danger").name).toBe("Info");
  expect(toastIcon("已移除 300 张图片，释放 5 GB", "success").name).toBe("Trash");
  expect(toastIcon("Unexpected error", "danger").name).toBe("OctagonX");
});

it("uses the current status and keeps operation icons neutral", () => {
  expect(toastIcon("链接已复制", "loading").name).toBe("LoaderCircle");
  expect(toastIcon("代码已复制", "success").tone).toBe("neutral");
  expect(toastIcon("Starred", "success").tone).toBe("filled");
  expect(toastIcon("Unstarred", "success").tone).toBe("neutral");
  expect(toastIcon("已移除字体", "success").name).toBe("Trash");
  expect(toastIcon("Font removed", "success").name).toBe("Trash");
  expect(toastIcon("Items added: 4", "neutral").name).toBe("CircleCheck");
});
