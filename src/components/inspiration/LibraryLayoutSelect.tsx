import { RiArrowDownSLine, RiCheckLine, RiLayoutGridLine, RiListCheck, RiListUnordered } from "@remixicon/react";
import { PopoverDialog } from "@/src/components/ui/Menu";
import { Button } from "@/src/components/ui/Button";

import { t } from "@/src/i18n/ui";

export type LibraryLayoutMode = "cards" | "list" | "compact-list";

const layouts = [
  { value: "cards", label: "卡片", Icon: RiLayoutGridLine },
  { value: "list", label: "列表", Icon: RiListCheck },
  { value: "compact-list", label: "紧凑列表", Icon: RiListUnordered },
] as const;

function LayoutPreview({ mode }: { mode: LibraryLayoutMode }) {
  return (
    <span className="library-layout-preview" data-layout={mode}>
      {Array.from({ length: mode === "cards" ? 4 : 3 }, (_, index) => (
        <span key={index} className="layout-preview-item">
          <span className="layout-preview-media" />
          <span className="layout-preview-copy">
            <i />
            <i />
            <i />
          </span>
        </span>
      ))}
    </span>
  );
}

export function LibraryLayoutSelect<T extends string>({
  value,
  onChange,
  sort,
  options,
  onSort,
}: {
  value: LibraryLayoutMode;
  onChange: (mode: LibraryLayoutMode) => void;
  sort?: T;
  options?: { value: T; label: string }[];
  onSort?: (sort: T) => void;
}) {
  const Icon = layouts.find((row) => row.value === value)?.Icon ?? RiLayoutGridLine;
  return (
    <PopoverDialog
      className="display-options"
      label={t("显示")}
      trigger={
        <Button variant="secondary" className="toolbar-trigger">
          <Icon size={16} />
          {t("显示")}
          <RiArrowDownSLine size={16} />
        </Button>
      }
    >
      {() => (
        <>
          <p>{t("视图")}</p>
          <div className="display-layouts">
            {layouts.map((row) => (
              <Button key={row.value} variant="ghost" aria-pressed={row.value === value} onPress={() => onChange(row.value)}>
                <LayoutPreview mode={row.value} />
                {t(row.label)}
              </Button>
            ))}
          </div>
          {options && (
            <>
              <p>{t("排序方式")}</p>
              {options.map((row) => (
                <Button key={row.value} variant="ghost" aria-pressed={sort === row.value} onPress={() => onSort?.(row.value)}>
                  {t(row.label)}
                  {sort === row.value && <RiCheckLine size={16} />}
                </Button>
              ))}
            </>
          )}
        </>
      )}
    </PopoverDialog>
  );
}
