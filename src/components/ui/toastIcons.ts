import { enUS } from "@/src/i18n/messages.en";
import Archive from "kubai-icons-react/line/icons/archive";
import ArchiveX from "kubai-icons-react/line/icons/archive-x";
import BookCheck from "kubai-icons-react/line/icons/book-check";
import BookOpen from "kubai-icons-react/line/icons/book-open";
import BookmarkCheck from "kubai-icons-react/line/icons/bookmark-check";
import BroomSparkles from "kubai-icons-react/line/icons/broom-sparkles";
import CircleCheck from "kubai-icons-react/line/icons/circle-check";
import ClipboardCheck from "kubai-icons-react/line/icons/clipboard-check";
import ClipboardX from "kubai-icons-react/line/icons/clipboard-x";
import Download from "kubai-icons-react/line/icons/download";
import FolderCheck from "kubai-icons-react/line/icons/folder-check";
import FolderInput from "kubai-icons-react/line/icons/folder-input";
import FolderOutput from "kubai-icons-react/line/icons/folder-output";
import FolderX from "kubai-icons-react/line/icons/folder-x";
import Info from "kubai-icons-react/line/icons/info";
import LoaderCircle from "kubai-icons-react/line/icons/loader-circle";
import OctagonX from "kubai-icons-react/line/icons/octagon-x";
import RotateCcw from "kubai-icons-react/line/icons/rotate-ccw";
import Sparkles from "kubai-icons-react/line/icons/sparkles";
import Star from "kubai-icons-react/line/icons/star";
import Tag from "kubai-icons-react/line/icons/tag";
import Trash from "kubai-icons-react/line/icons/trash";
import TriangleAlert from "kubai-icons-react/line/icons/triangle-alert";

const icons = {
  Archive,
  ArchiveX,
  BookCheck,
  BookOpen,
  BookmarkCheck,
  BroomSparkles,
  CircleCheck,
  ClipboardCheck,
  ClipboardX,
  Download,
  FolderCheck,
  FolderInput,
  FolderOutput,
  FolderX,
  Info,
  LoaderCircle,
  OctagonX,
  RotateCcw,
  Sparkles,
  Star,
  Tag,
  Trash,
  TriangleAlert,
};
type Name = keyof typeof icons;
const messages = new Map<string, Name>();
const dynamic: [RegExp, Name][] = [];
// Match existing translated message templates. Values such as domains and counts
// are never stored or used as regular expressions.
function register(name: Name, ...keys: string[]) {
  for (const key of keys) {
    for (const title of [key, enUS[key]]) {
      if (!title) continue;
      if (!title.includes("{")) messages.set(title, name);
      else {
        const parts = title.split(/\{\w+\}/).map((part) => part.replace(/[.*+?^$()|[\]\\]/g, "\\$&"));
        dynamic.push([new RegExp("^" + parts.join(".+?") + "$"), name]);
      }
    }
  }
}
register(
  "OctagonX",
  "操作失败，请重试",
  "保存失败，请稍后重试。",
  "未能更新阅读状态，请重试。",
  "未能保存灵感集，请重试。",
  "无法读取页面 OG 图，已保留原封面",
  "未能完成长截图，已保留原封面",
  "截图失败，请重新选择「网站截图」后在原网页点击 Wispora 图标",
  "图片加载失败",
  "重试 AI 任务失败",
  "未能更新图片缓存，请重试。",
  "导出失败，请重试。",
  "未能保存按钮样式，请重试。",
  "检查更新失败，请稍后重试。",
  "撤回失败",
  "撤回失败，请稍后重试",
  "撤回归档失败，请稍后重试",
  "撤回失败：收藏项已存在",
  "撤回添加失败，请稍后重试",
  "撤回取消归档失败，请稍后重试",
);
register("ClipboardCheck", "链接已复制", "代码已复制");
register("ClipboardX", "复制链接失败", "复制代码失败");
register(
  "CircleCheck",
  "修改已保存",
  "标签已合并",
  "标签已保存",
  "文章封面已更新",
  "已添加 {count} 个收藏项",
  "AI 设置已保存",
  "已恢复 {added} 条收藏，新增 {collections} 个灵感集。",
  "备份已合并。",
);
register("Archive", "已归档收藏项", "已归档 {count} 项收藏");
register(
  "Trash",
  "已移除字体",
  "已删除收藏项",
  "已删除 {count} 项收藏",
  "标签已删除",
  "已移除 1 张图片，释放 {size}",
  "已移除 {count} 张图片，释放 {size}",
);
register(
  "TriangleAlert",
  "该收藏项已不可用",
  "请选择或输入标签",
  "未获网站授权，已保留原封面",
  "未找到页面 OG 图，已保留原封面",
  "请选择图片文件",
  "已打开 {opened} / {total} 个页面",
  "收藏库已合并，偏好设置未能恢复。请检查本机设置。",
  "暂时无法确认是否有更新，请稍后再试。",
);
register("ArchiveX", "已取消归档");
register("BookmarkCheck", "已添加收藏项");
register("BookCheck", "已标为已读");
register("BookOpen", "已标为未读");
register("Star", "已标为星标", "已取消星标");
register("FolderOutput", "已移出灵感集", "已从灵感集移除", "已从灵感集移出 {count} 项收藏");
register("Tag", "已移除标签", "已为 {count} 项收藏添加标签");
register(
  "Info",
  "打开灵感集菜单，选择「固定到侧栏」，就能在侧栏快速访问。",
  "已跳过快捷视图“{name}”",
  "已跳过快捷视图",
  "内容类型已更改，AI 整理已重新排队",
  "新增 {added}，已有 {existing}，失败 {failed}",
  "已撤销 {domain} 的访问权限",
  "已经是最新版本",
  "发现新版本 v{version}，请关闭扩展页面等待浏览器更新。",
  "发现新版本，请关闭扩展页面等待浏览器更新。",
  "请在已安装的浏览器扩展中检查更新。",
);
register("FolderCheck", "灵感集已创建", "灵感集已重命名", "已更新灵感集", "已存为灵感集“{name}”");
register("FolderX", "灵感集已删除，收藏项仍在收藏库");
register("FolderInput", "已加入当前灵感集", "新增 {added} 项，已有 {skipped} 项");
register("Sparkles", "已提交 AI 整理", "已提交描述和标签整理", "仅整理描述，保留现有标签", "仅补充标签，保留现有描述");
register("BroomSparkles", "已清理图片缓存");
register("Download", "已开始下载图片", "已开始下载 {count} 张图片");
register("RotateCcw", "已撤回归档", "已恢复归档", "已撤回删除", "已撤回添加", "已撤回批量添加");

const fallback = {
  neutral: "Info",
  success: "CircleCheck",
  danger: "OctagonX",
  warning: "TriangleAlert",
  info: "Info",
  loading: "LoaderCircle",
} as const;
export function toastIcon(title: string, type: keyof typeof fallback) {
  const name =
    type === "loading"
      ? "LoaderCircle"
      : (messages.get(title) ?? dynamic.find(([pattern]) => pattern.test(title))?.[1] ?? fallback[type]);
  const tone =
    name === "Star" && /^(已标为星标|Starred)$/.test(title)
      ? "filled"
      : ((
          {
            CircleCheck: "success",
            OctagonX: "danger",
            ClipboardX: "danger",
            TriangleAlert: "warning",
            Info: "info",
          } as Partial<Record<Name, string>>
        )[name] ?? "neutral");
  return { Icon: icons[name], tone, name };
}
