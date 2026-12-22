import { LayoutDashboard } from "kubai-icons-react/line";
import { Prefs, type ViewConfig } from "./LayoutPreferences";
import { CheckIcon, GridIcon, ListIcon, LayoutListIcon } from "@/src/components/ui/icons";
import { PopoverDialog } from "@/src/components/ui/Menu";
import { Button } from "@/src/components/ui/Button";

import { t } from "@/src/i18n/ui";

export type LibraryLayoutMode = "cards" | "list" | "compact-list";

const layoutIcons = {
  cards: GridIcon,
  list: LayoutListIcon,
  "compact-list": ListIcon,
} as const;

export function LibraryLayoutSelect<T extends string>({
  value,
  cfg,
  change,
  sort,
  options,
  onSort,
}: {
  value: LibraryLayoutMode;
  cfg: ViewConfig;
  change: (c: ViewConfig) => void;
  sort?: T;
  options?: { value: T; label: string }[];
  onSort?: (sort: T) => void;
}) {
  const LayoutIcon = layoutIcons[value];
  return (
    <PopoverDialog
      className="display-options"
      dialogClassName="layout-dialog"
      label={t("显示")}
      trigger={
        <Button variant="ghost" size="sm" className="toolbar-trigger display-trigger">
          {cfg.view === "m" ? (
            <LayoutDashboard focusable="false" trigger="none" size={20} aria-hidden="true" />
          ) : (
            <LayoutIcon trigger="parent" size={20} aria-hidden="true" />
          )}
          {t("显示")}
        </Button>
      }
    >
      {() => (
        <>
          <p>{t("视图")}</p>
          <Prefs cfg={cfg} change={change} />
          {options && (
            <>
              <p className="display-section">{t("排序")}</p>
              {options.map((row) => (
                <Button
                  key={row.value}
                  className="display-sort"
                  variant="ghost"
                  aria-pressed={sort === row.value}
                  onPress={() => onSort?.(row.value)}
                >
                  {t(row.label)}
                  {sort === row.value && <CheckIcon size={18} />}
                </Button>
              ))}
            </>
          )}
        </>
      )}
    </PopoverDialog>
  );
}
