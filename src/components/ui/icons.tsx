import Eye from "kubai-icons-react/line/icons/eye";
import EyeOff from "kubai-icons-react/line/icons/eye-off";
import Lock from "kubai-icons-react/line/icons/lock";
import Server from "kubai-icons-react/line/icons/server";
import FileArchive from "kubai-icons-react/line/icons/file-archive";
import Shield from "kubai-icons-react/line/icons/shield-check";
import { createContext, forwardRef, memo, useContext } from "react";
import type { KubaiIconComponent, KubaiIconProps } from "kubai-icons-react/line";
import Adjust from "kubai-icons-react/line/icons/sliders";
import Archive from "kubai-icons-react/line/icons/archive";
import ArrowUp from "kubai-icons-react/line/icons/arrow-up";
import ArrowLeft from "kubai-icons-react/line/icons/arrow-left";
import ArrowRight from "kubai-icons-react/line/icons/arrow-right";
import TabGroup from "kubai-icons-react/line/icons/tab-group";
import Tags from "kubai-icons-react/line/icons/tags";
import BookCheck from "kubai-icons-react/line/icons/book-check";
import BookClosed from "kubai-icons-react/line/icons/book";
import Book from "kubai-icons-react/line/icons/book-open";
import Check from "kubai-icons-react/line/icons/check";
import ChevronDown from "kubai-icons-react/line/icons/chevron-down";
import ArrowUpDown from "kubai-icons-react/line/icons/arrow-up-down";
import ChevronLeft from "kubai-icons-react/line/icons/chevron-left";
import ChevronRight from "kubai-icons-react/line/icons/chevron-right";
import Circle from "kubai-icons-react/line/icons/circle";
import CircleCheck from "kubai-icons-react/line/icons/circle-check";
import Shapes from "kubai-icons-react/line/icons/shapes";
import CircleDot from "kubai-icons-react/line/icons/circle-dot";
import TextSearch from "kubai-icons-react/line/icons/text-search";
import CircleCross from "kubai-icons-react/line/icons/circle-x";
import Clock from "kubai-icons-react/line/icons/clock";
import Close from "kubai-icons-react/line/icons/x";
import ColorPalette from "kubai-icons-react/line/icons/palette";
import Sun from "kubai-icons-react/line/icons/sun";
import Moon from "kubai-icons-react/line/icons/moon";
import Contrast from "kubai-icons-react/line/icons/contrast";
import WrapText from "kubai-icons-react/line/icons/wrap-text";
import Copy from "kubai-icons-react/line/icons/copy";
import HardDrive from "kubai-icons-react/line/icons/hard-drive";
import Database from "kubai-icons-react/line/icons/database";
import Download from "kubai-icons-react/line/icons/download";
import ExternalLink from "kubai-icons-react/line/icons/external-link";
import File from "kubai-icons-react/line/icons/file-text";
import Bookmark from "kubai-icons-react/line/icons/bookmark";
import Folder from "kubai-icons-react/line/icons/folder";
import FolderPlus from "kubai-icons-react/line/icons/folder-plus";
import Globe from "kubai-icons-react/line/icons/globe";
import Layers from "kubai-icons-react/line/icons/layers";
import LayersPlus from "kubai-icons-react/line/icons/layers-plus";
import Grid from "kubai-icons-react/line/icons/layout-grid";
import Ideate from "kubai-icons-react/line/icons/lightbulb";
import Camera from "kubai-icons-react/line/icons/camera";
import Image from "kubai-icons-react/line/icons/image";
import Import from "kubai-icons-react/line/icons/import";
import Inbox from "kubai-icons-react/line/icons/inbox";
import InfoCircle from "kubai-icons-react/line/icons/info";
import Sparkles from "kubai-icons-react/line/icons/sparkles";
import KeySquare from "kubai-icons-react/line/icons/key-square";
import ClipboardPaste from "kubai-icons-react/line/icons/clipboard-paste";
import Link from "kubai-icons-react/line/icons/link";
import List from "kubai-icons-react/line/icons/list";
import ListChecks from "kubai-icons-react/line/icons/list-checks";
import LayoutList from "kubai-icons-react/line/icons/layout-list";
import Loader from "kubai-icons-react/line/icons/loader";
import UserCheck from "kubai-icons-react/line/icons/user-check";
import Menu from "kubai-icons-react/line/icons/menu";
import MinusCircle from "kubai-icons-react/line/icons/circle-minus";
import More from "kubai-icons-react/line/icons/more-horizontal";
import Newspaper from "kubai-icons-react/line/icons/newspaper";
import Pencil from "kubai-icons-react/line/icons/pencil";
import Pin from "kubai-icons-react/line/icons/pin";
import PinOff from "kubai-icons-react/line/icons/pin-off";
import Minus from "kubai-icons-react/line/icons/minus";
import Maximize from "kubai-icons-react/line/icons/maximize";
import Minimize from "kubai-icons-react/line/icons/minimize";
import Plus from "kubai-icons-react/line/icons/plus";
import Recent from "kubai-icons-react/line/icons/history";
import Refresh from "kubai-icons-react/line/icons/rotate-cw";
import Search from "kubai-icons-react/line/icons/search";
import Settings from "kubai-icons-react/line/icons/settings";
import Sidebar from "kubai-icons-react/line/icons/sidebar";
import PanelRight from "kubai-icons-react/line/icons/panel-right";
import Star from "kubai-icons-react/line/icons/star";
import Trash from "kubai-icons-react/line/icons/trash";
import Warning from "kubai-icons-react/line/icons/triangle-alert";

// Only navigation items opt into a persistent selected variant.
export const NavigationIconState = createContext<boolean | null>(null);

function interfaceIcon(Icon: KubaiIconComponent, stroke = 1.75) {
  const Component = forwardRef<SVGSVGElement, KubaiIconProps>(
    ({ size = 18, ...props }, ref) => {
      const selected = useContext(NavigationIconState);
      return (
        <Icon
          ref={ref}
          size={size}
          strokeWidth={size === 32 ? 1.5 : stroke}
          variant={selected ? "fill" : "outline"}
          trigger={selected === null ? "none" : "parent"}
          {...props}
        />
      );
    },
  );
  Component.displayName = Icon.displayName;
  return memo(Component);
}

export const AdjustIcon = /* @__PURE__ */ interfaceIcon(Adjust);
export const EyeIcon = /* @__PURE__ */ interfaceIcon(Eye);
export const EyeOffIcon = /* @__PURE__ */ interfaceIcon(EyeOff);
export const LockIcon = /* @__PURE__ */ interfaceIcon(Lock);
export const ServerIcon = /* @__PURE__ */ interfaceIcon(Server);
export const FileArchiveIcon = /* @__PURE__ */ interfaceIcon(FileArchive);
export const ArchiveIcon = /* @__PURE__ */ interfaceIcon(Archive);
export const ArrowUpIcon = /* @__PURE__ */ interfaceIcon(ArrowUp);
export const ArrowLeftIcon = /* @__PURE__ */ interfaceIcon(ArrowLeft);
export const ArrowRightIcon = /* @__PURE__ */ interfaceIcon(ArrowRight);
export const TabGroupIcon = /* @__PURE__ */ interfaceIcon(TabGroup);
export const TagsIcon = /* @__PURE__ */ interfaceIcon(Tags);
export const BookCheckIcon = /* @__PURE__ */ interfaceIcon(BookCheck);
export const BookClosedIcon = /* @__PURE__ */ interfaceIcon(BookClosed);
export const BookIcon = /* @__PURE__ */ interfaceIcon(Book);
export const CheckIcon = /* @__PURE__ */ interfaceIcon(Check);
export const ChevronDownIcon = /* @__PURE__ */ interfaceIcon(ChevronDown, 2);
export const ArrowUpDownIcon = /* @__PURE__ */ interfaceIcon(ArrowUpDown, 2);
export const ChevronLeftIcon = /* @__PURE__ */ interfaceIcon(ChevronLeft, 2);
export const ChevronRightIcon = /* @__PURE__ */ interfaceIcon(ChevronRight, 2);
export const CircleIcon = /* @__PURE__ */ interfaceIcon(Circle);
export const CircleCheckIcon = /* @__PURE__ */ interfaceIcon(CircleCheck);
export const ShapesIcon = /* @__PURE__ */ interfaceIcon(Shapes);
export const CircleDotIcon = /* @__PURE__ */ interfaceIcon(CircleDot);
export const TextSearchIcon = /* @__PURE__ */ interfaceIcon(TextSearch);
export const CircleCrossIcon = /* @__PURE__ */ interfaceIcon(CircleCross);
export const ClockIcon = /* @__PURE__ */ interfaceIcon(Clock);
export const CloseIcon = /* @__PURE__ */ interfaceIcon(Close);
export const ColorPaletteIcon = /* @__PURE__ */ interfaceIcon(ColorPalette);
export const SunIcon = /* @__PURE__ */ interfaceIcon(Sun);
export const MoonIcon = /* @__PURE__ */ interfaceIcon(Moon);
export const ContrastIcon = /* @__PURE__ */ interfaceIcon(Contrast);
export const WrapTextIcon = /* @__PURE__ */ interfaceIcon(WrapText);
export const CopyIcon = /* @__PURE__ */ interfaceIcon(Copy);
export const HardDriveIcon = /* @__PURE__ */ interfaceIcon(HardDrive);
export const DatabaseIcon = /* @__PURE__ */ interfaceIcon(Database);
export const DownloadIcon = /* @__PURE__ */ interfaceIcon(Download);
export const ExternalLinkIcon = /* @__PURE__ */ interfaceIcon(ExternalLink);
export const FileIcon = /* @__PURE__ */ interfaceIcon(File);
export const BookmarkIcon = /* @__PURE__ */ interfaceIcon(Bookmark);
export const FolderIcon = /* @__PURE__ */ interfaceIcon(Folder);
export const FolderPlusIcon = /* @__PURE__ */ interfaceIcon(FolderPlus);
export const GlobeIcon = /* @__PURE__ */ interfaceIcon(Globe);
export const LayersIcon = /* @__PURE__ */ interfaceIcon(Layers);
export const LayersPlusIcon = /* @__PURE__ */ interfaceIcon(LayersPlus);
export const GridIcon = /* @__PURE__ */ interfaceIcon(Grid);
export const IdeateIcon = /* @__PURE__ */ interfaceIcon(Ideate);
export const CameraIcon = /* @__PURE__ */ interfaceIcon(Camera);
export const ImageIcon = /* @__PURE__ */ interfaceIcon(Image);
export const ImportIcon = /* @__PURE__ */ interfaceIcon(Import);
export const InboxIcon = /* @__PURE__ */ interfaceIcon(Inbox);
export const InfoCircleIcon = /* @__PURE__ */ interfaceIcon(InfoCircle);
export const SparklesIcon = /* @__PURE__ */ interfaceIcon(Sparkles);
export const KeySquareIcon = /* @__PURE__ */ interfaceIcon(KeySquare);
export const ClipboardPasteIcon = /* @__PURE__ */ interfaceIcon(ClipboardPaste);
export const LinkIcon = /* @__PURE__ */ interfaceIcon(Link);
export const ListIcon = /* @__PURE__ */ interfaceIcon(List);
export const ListChecksIcon = /* @__PURE__ */ interfaceIcon(ListChecks);
export const LayoutListIcon = /* @__PURE__ */ interfaceIcon(LayoutList);
export const LoaderIcon = /* @__PURE__ */ interfaceIcon(Loader);
export const UserCheckIcon = /* @__PURE__ */ interfaceIcon(UserCheck);
export const MenuIcon = /* @__PURE__ */ interfaceIcon(Menu);
export const MinusCircleIcon = /* @__PURE__ */ interfaceIcon(MinusCircle);
export const MoreIcon = /* @__PURE__ */ interfaceIcon(More);
export const NewspaperIcon = /* @__PURE__ */ interfaceIcon(Newspaper);
export const PencilIcon = /* @__PURE__ */ interfaceIcon(Pencil);
export const PinIcon = /* @__PURE__ */ interfaceIcon(Pin);
export const PinOffIcon = /* @__PURE__ */ interfaceIcon(PinOff);
export const MinusIcon = /* @__PURE__ */ interfaceIcon(Minus);
export const MaximizeIcon = /* @__PURE__ */ interfaceIcon(Maximize);
export const MinimizeIcon = /* @__PURE__ */ interfaceIcon(Minimize);
export const PlusIcon = /* @__PURE__ */ interfaceIcon(Plus);
export const RecentIcon = /* @__PURE__ */ interfaceIcon(Recent);
export const RefreshIcon = /* @__PURE__ */ interfaceIcon(Refresh);
export const SearchIcon = /* @__PURE__ */ interfaceIcon(Search);
export const SettingsIcon = /* @__PURE__ */ interfaceIcon(Settings);
export const PanelRightIcon = /* @__PURE__ */ interfaceIcon(PanelRight);
export const SidebarIcon = /* @__PURE__ */ interfaceIcon(Sidebar);
export const StarIcon = /* @__PURE__ */ interfaceIcon(Star);
export const TrashIcon = /* @__PURE__ */ interfaceIcon(Trash);
export const WarningIcon = /* @__PURE__ */ interfaceIcon(Warning);

export const ShieldIcon = /* @__PURE__ */ interfaceIcon(Shield);
