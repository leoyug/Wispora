import { CheckIcon, ChevronDownIcon } from "@/src/components/ui/icons";
import { useState, type ReactNode } from "react";
import { useFacetSearch } from "./FacetFilter";
import { OptionMatch } from "./OptionMatch";
import { t } from "@/src/i18n/ui";
import { FieldInputContext, Dialog, DialogTrigger, Button, ListBox, ListBoxItem, Popover, Select, SelectValue } from "react-aria-components";
import { MenuHighlight } from "./MenuHighlight";
import { cn } from "@/src/lib/cn";

interface SelectMenuOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  preview?: ReactNode;
  hint?: string;
  separatorBefore?: boolean;
}

interface SelectMenuProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<SelectMenuOption<T>>;
  onChange: (value: T) => void;
  icon?: ReactNode;
  className?: string;
  triggerLabel?: string;
  isDisabled?: boolean;
  searchPlaceholder?: string;
  variant?: "default" | "visual";
}

export function SelectMenu<T extends string>({ label, value, options, onChange, icon, className, triggerLabel, isDisabled, searchPlaceholder, variant = "default" }: SelectMenuProps<T>) {
  const selected = options.find((option) => option.value === value);
  const { query, visibleOptions, searchField, resetQuery } = useFacetSearch(options, label, searchPlaceholder);
  const [open, setOpen] = useState(false);
  if (searchPlaceholder) {
    return <FieldInputContext.Provider value={null}><div className={cn("select-menu", className)}>
      <DialogTrigger isOpen={open} onOpenChange={(next) => { if (next) resetQuery(); setOpen(next); }}>
        <Button className="toolbar-trigger select-menu-trigger" aria-label={label + " · " + (selected?.label ?? value)}>
          <span>{selected?.label ?? value}</span>
          <ChevronDownIcon className="select-menu-chevron" size={16} aria-hidden="true" />
        </Button>
        <Popover className="popover-surface facet-filter-popover searchable-select" placement="bottom end" offset={6}>
          <Dialog className="facet-filter-dialog" aria-label={label}>
            {searchField}
              <MenuHighlight key={query}><ListBox className="select-menu-list" aria-label={label} selectionMode="single"
                selectedKeys={[value]} items={visibleOptions} disallowEmptySelection onSelectionChange={keys => {
                  if (keys === "all" || !keys.size) return;
                  const key = [...keys][0];
                  onChange(String(key) as T);
                  setOpen(false);
                }} renderEmptyState={() => <p className="facet-filter-empty">{t("没有匹配的选项")}</p>}>
                {option => <ListBoxItem id={option.value} className={cn("select-menu-option", option.separatorBefore && "menu-item-separated")} textValue={option.label}>
                  <span className="select-menu-option-label"><OptionMatch text={option.label} query={query.trim()} /></span>
                  <CheckIcon className="select-menu-check" size={18} aria-hidden="true" />
                </ListBoxItem>}
              </ListBox></MenuHighlight>
          </Dialog>
        </Popover>
      </DialogTrigger>
    </div></FieldInputContext.Provider>;
  }
  return (
    <Select isDisabled={isDisabled} className={cn("select-menu", className)} aria-label={label} selectedKey={value} onSelectionChange={(key) => key !== null && onChange(String(key) as T)}>
      <Button className="toolbar-trigger select-menu-trigger" aria-label={label}>
        {selected?.icon ?? icon}
        <SelectValue>{({ selectedText }) => triggerLabel ?? selectedText}</SelectValue>
        <ChevronDownIcon className="select-menu-chevron" size={16} aria-hidden="true" />
      </Button>
      <Popover className={cn("popover-surface select-menu-popover", variant === "visual" && "select-menu-visual")} placement="bottom end" offset={6}>
        <MenuHighlight grid={variant === "visual"}><ListBox className="select-menu-list" items={options} layout={variant === "visual" ? "grid" : "stack"}>
          {(option) => (
            <ListBoxItem id={option.value} className={cn("select-menu-option", option.separatorBefore && "menu-item-separated")} textValue={option.label}>
              {variant === "visual" ? <div className="select-menu-preview" aria-hidden="true">{option.preview}</div> : null}
              <span className="select-menu-option-label">{variant === "default" && option.icon}{option.label}{option.hint && <small>{option.hint}</small>}</span>
              <CheckIcon className="select-menu-check" size={18} aria-hidden="true" />
            </ListBoxItem>
          )}
        </ListBox></MenuHighlight>
      </Popover>
    </Select>
  );
}
