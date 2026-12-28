import Layers from "kubai-icons-react/icons/layers";
import Palette from "kubai-icons-react/icons/palette";
import PenTool from "kubai-icons-react/icons/pen-tool";
import Lightbulb from "kubai-icons-react/icons/lightbulb";
import Shapes from "kubai-icons-react/icons/shapes";
import Image from "kubai-icons-react/icons/image";
import Sparkles from "kubai-icons-react/icons/sparkles";
import Pencil from "kubai-icons-react/icons/pencil";
import Puzzle from "kubai-icons-react/icons/puzzle";
import Monitor from "kubai-icons-react/icons/monitor";
import Smartphone from "kubai-icons-react/icons/smartphone";
import Code from "kubai-icons-react/icons/code";
import Globe from "kubai-icons-react/icons/globe";
import Terminal from "kubai-icons-react/icons/terminal";
import Database from "kubai-icons-react/icons/database";
import Cpu from "kubai-icons-react/icons/cpu";
import Cloud from "kubai-icons-react/icons/cloud";
import Link from "kubai-icons-react/icons/link";
import Rocket from "kubai-icons-react/icons/rocket";
import Settings from "kubai-icons-react/icons/settings";
import Package from "kubai-icons-react/icons/package";
import BookOpen from "kubai-icons-react/icons/book-open";
import Camera from "kubai-icons-react/icons/camera";
import Bookmark from "kubai-icons-react/icons/bookmark";
import Newspaper from "kubai-icons-react/icons/newspaper";
import GraduationCap from "kubai-icons-react/icons/graduation-cap";
import Music from "kubai-icons-react/icons/music";
import Film from "kubai-icons-react/icons/film";
import Headphones from "kubai-icons-react/icons/headphones";
import Mic from "kubai-icons-react/icons/mic";
import Gamepad from "kubai-icons-react/icons/gamepad";
import Notebook from "kubai-icons-react/icons/notebook";
import Heart from "kubai-icons-react/icons/heart";
import Star from "kubai-icons-react/icons/star";
import Coffee from "kubai-icons-react/icons/coffee";
import Compass from "kubai-icons-react/icons/compass";
import Plane from "kubai-icons-react/icons/plane";
import Home from "kubai-icons-react/icons/home";
import ShoppingBag from "kubai-icons-react/icons/shopping-bag";
import Briefcase from "kubai-icons-react/icons/briefcase";
import Calendar from "kubai-icons-react/icons/calendar";
import Leaf from "kubai-icons-react/icons/leaf";
import { FolderIcon } from "@/src/components/ui/icons";
import type { CollectionIconName } from "@/src/domain/inspiration";

export const iconCategories = ["全部", "设计", "开发", "内容", "生活"] as const;
export const iconOptions = {
  "layers": { Icon: Layers, label: "图层", group: "设计", color: "var(--color-content-collection-violet)" },
  "palette": { Icon: Palette, label: "调色板", group: "设计", color: "var(--color-content-collection-pink)" },
  "pen-tool": { Icon: PenTool, label: "钢笔", group: "设计", color: "var(--color-content-collection-orange)" },
  "lightbulb": { Icon: Lightbulb, label: "灯泡", group: "设计", color: "var(--color-content-collection-orange)" },
  "shapes": { Icon: Shapes, label: "形状", group: "设计", color: "var(--color-content-collection-blue)" },
  "image": { Icon: Image, label: "图片", group: "设计", color: "var(--color-content-collection-green)" },
  "sparkles": { Icon: Sparkles, label: "闪光", group: "设计", color: "var(--color-content-collection-violet)" },
  "pencil": { Icon: Pencil, label: "铅笔", group: "设计", color: "var(--color-content-collection-orange)" },
  "puzzle": { Icon: Puzzle, label: "拼图", group: "设计", color: "var(--color-content-collection-green)" },
  "monitor": { Icon: Monitor, label: "显示器", group: "设计", color: "var(--color-content-collection-blue)" },
  "smartphone": { Icon: Smartphone, label: "手机", group: "设计", color: "var(--color-content-collection-pink)" },
  "code": { Icon: Code, label: "代码", group: "开发", color: "var(--color-content-collection-green)" },
  "globe": { Icon: Globe, label: "地球", group: "开发", color: "var(--color-content-collection-blue)" },
  "terminal": { Icon: Terminal, label: "终端", group: "开发", color: "var(--color-content-collection-violet)" },
  "database": { Icon: Database, label: "数据库", group: "开发", color: "var(--color-content-collection-blue)" },
  "cpu": { Icon: Cpu, label: "芯片", group: "开发", color: "var(--color-content-collection-orange)" },
  "cloud": { Icon: Cloud, label: "云端", group: "开发", color: "var(--color-content-collection-blue)" },
  "link": { Icon: Link, label: "链接", group: "开发", color: "var(--color-content-collection-pink)" },
  "rocket": { Icon: Rocket, label: "火箭", group: "开发", color: "var(--color-content-collection-orange)" },
  "settings": { Icon: Settings, label: "设置", group: "开发", color: "var(--color-content-collection-violet)" },
  "package": { Icon: Package, label: "软件包", group: "开发", color: "var(--color-content-collection-green)" },
  "book-open": { Icon: BookOpen, label: "打开的书", group: "内容", color: "var(--color-content-collection-violet)" },
  "camera": { Icon: Camera, label: "相机", group: "内容", color: "var(--color-content-collection-blue)" },
  "bookmark": { Icon: Bookmark, label: "书签", group: "内容", color: "var(--color-content-collection-pink)" },
  "newspaper": { Icon: Newspaper, label: "报纸", group: "内容", color: "var(--color-content-collection-green)" },
  "graduation-cap": { Icon: GraduationCap, label: "毕业帽", group: "内容", color: "var(--color-content-collection-blue)" },
  "music": { Icon: Music, label: "音乐", group: "内容", color: "var(--color-content-collection-pink)" },
  "film": { Icon: Film, label: "电影", group: "内容", color: "var(--color-content-collection-violet)" },
  "headphones": { Icon: Headphones, label: "耳机", group: "内容", color: "var(--color-content-collection-orange)" },
  "mic": { Icon: Mic, label: "麦克风", group: "内容", color: "var(--color-content-collection-blue)" },
  "gamepad": { Icon: Gamepad, label: "游戏手柄", group: "内容", color: "var(--color-content-collection-green)" },
  "notebook": { Icon: Notebook, label: "笔记本", group: "内容", color: "var(--color-content-collection-violet)" },
  "heart": { Icon: Heart, label: "爱心", group: "生活", color: "var(--color-content-collection-pink)" },
  "star": { Icon: Star, label: "星标", group: "生活", color: "var(--color-content-collection-orange)" },
  "coffee": { Icon: Coffee, label: "咖啡", group: "生活", color: "var(--color-content-collection-orange)" },
  "compass": { Icon: Compass, label: "指南针", group: "生活", color: "var(--color-content-collection-blue)" },
  "plane": { Icon: Plane, label: "飞机", group: "生活", color: "var(--color-content-collection-violet)" },
  "home": { Icon: Home, label: "主页", group: "生活", color: "var(--color-content-collection-green)" },
  "shopping-bag": { Icon: ShoppingBag, label: "购物袋", group: "生活", color: "var(--color-content-collection-pink)" },
  "briefcase": { Icon: Briefcase, label: "公文包", group: "生活", color: "var(--color-content-collection-blue)" },
  "calendar": { Icon: Calendar, label: "日历", group: "生活", color: "var(--color-content-collection-orange)" },
  "leaf": { Icon: Leaf, label: "叶子", group: "生活", color: "var(--color-content-collection-green)" },
} satisfies Record<CollectionIconName, { Icon: typeof Layers; label: string; group: typeof iconCategories[number]; color: string }>;

export function CollectionIcon({ name, size = 20 }: { name?: CollectionIconName; size?: number }) {
  const option = name && iconOptions[name];
  if (!option) return <FolderIcon size={size} />;
  const { Icon, color } = option;
  return <Icon className="collection-layered-icon" size={size} color={color} trigger="none" focusable="false" aria-hidden="true" />;
}
