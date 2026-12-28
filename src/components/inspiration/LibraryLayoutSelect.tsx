import { SlidingHighlight } from "@/src/components/ui/SlidingHighlight";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { LayoutIcon } from "@/src/components/icons/display";
import { Prefs, type ViewConfig } from "./LayoutPreferences";
import { CheckIcon } from "@/src/components/ui/icons";
import { PopoverDialog } from "@/src/components/ui/Menu";
import { Button } from "@/src/components/ui/Button";

import { t } from "@/src/i18n/ui";

export type LibraryLayoutMode = "cards" | "list" | "compact-list";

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
  return (
    <PopoverDialog
      className="display-options"
      dialogClassName="layout-dialog"
      label={t("显示")}
      trigger={
        <Button variant="ghost" size="sm" className="toolbar-trigger display-trigger">
          <LayoutIcon mode={cfg.view === "m" ? "masonry" : value} />
          {t("显示")}
        </Button>
      }
    >
      {() => (
        <ScrollArea orientation="vertical" viewportProps={{className:"highlight-viewport"}}>
          <SlidingHighlight key={cfg.view} selector=".display-sort, .layout-control" />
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
        </ScrollArea>
      )}
    </PopoverDialog>
  );
}
