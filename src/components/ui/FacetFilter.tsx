import { ChevronDownIcon } from "@/src/components/ui/icons";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Checkbox, Dialog, DialogTrigger, FieldInputContext, Popover } from "react-aria-components";
import { OptionMatch } from "./OptionMatch";
import { Button } from "./Button";
import { CheckboxIndicator } from "./CheckboxIndicator";
import { ToggleGroup, ToggleGroupItem } from "./ToggleGroup";
import { CompactSearchField } from "./SearchField";
import { t, tf } from "@/src/i18n/ui";

export interface FacetOption {
  id: string;
  label: string;
  count?: number;
  disabled?: boolean;
}

interface FacetFilterProps {
 showSummary?:boolean;
  label: string;
  icon?: ReactNode;
  options: FacetOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  portalContainer?: Element | null;
  presentation?: "popover" | "inline" | "select";
  disallowEmptySelection?: boolean;
}

// Keep the query mounted with the trigger, even while the popover is closed.
export function useFacetSearch<T extends { label: string }>(options: readonly T[], label: string, searchPlaceholder?: string) {
  const [query, setQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const visibleOptions = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return normalized ? options.filter((option) => option.label.toLocaleLowerCase().includes(normalized)) : options;
  }, [options, query]);

  const searchField = searchPlaceholder ? (
    <CompactSearchField className="facet-filter-search" value={query} onChange={setQuery} aria-label={tf("搜索{name}", { name: label })} placeholder={searchPlaceholder} clearLabel={tf("清除{name}搜索", { name: label })} inputRef={searchInputRef} iconSize={15} />
  ) : null;
  return { query, visibleOptions, searchField, searchInputRef };
}

export function FacetFilter({ showSummary=false,label, icon, options, selectedValues, onChange, searchable = false, searchPlaceholder = "搜索……", portalContainer, presentation = "popover", disallowEmptySelection = false }: FacetFilterProps) {
  const { query, visibleOptions, searchField, searchInputRef } = useFacetSearch(
    options, label, searchable ? t(searchPlaceholder) : undefined,
  );

  const toggleOption = (id: string) => {
    const removing = selectedValues.includes(id);
    if (disallowEmptySelection && removing && selectedValues.length === 1) return;
    onChange(removing ? selectedValues.filter((value) => value !== id) : [...selectedValues, id]);
    // A selected zero-count option remains removable. Move focus before it
    // becomes disabled, so Escape still belongs to the open popover.
    if (removing && options.find((option) => option.id === id)?.disabled) {
      queueMicrotask(() => searchInputRef.current?.focus());
    }
  };

  if (presentation === "inline") return <ToggleGroup label={label} labelIcon={icon} selectionMode="multiple" disallowEmptySelection={disallowEmptySelection} selectedKeys={selectedValues} onSelectionChange={(keys) => onChange([...keys].map(String))} scrollable>{options.map((option) => <ToggleGroupItem key={option.id} id={option.id} isDisabled={option.disabled && !selectedValues.includes(option.id)}>{option.label}</ToggleGroupItem>)}</ToggleGroup>;

  const select = presentation === "select";
  const selected = options.filter((option) => selectedValues.includes(option.id));
  const summary = !selected.length ? t("请选择") : selected.length === options.length
    ? t("全部类型") : selected.map((option) => option.label).join(" / ");
  return (
    <FieldInputContext.Provider value={null}><DialogTrigger>
      {select ? <div className="select-menu">
        <Button variant="secondary" size="sm" className="toolbar-trigger select-menu-trigger" aria-label={label + " · " + summary}>
          <span>{summary}</span>
          <ChevronDownIcon className="select-menu-chevron" size={16} aria-hidden="true" />
        </Button>
      </div> : <Button variant="secondary" size="sm" className="toolbar-trigger facet-filter-trigger">
        {icon}
        <span>{label}</span>{showSummary&&selectedValues.length>0&&<span className="facet-summary"><span>{options.find(o=>o.id===selectedValues[0])?.label}</span>{selectedValues.length>1&&<span>+{selectedValues.length-1}</span>}</span>}
        <ChevronDownIcon className="facet-filter-chevron" size={16} aria-hidden="true" />
      </Button>}
      <Popover className={select ? "popover-surface facet-filter-popover facet-select-popover" : "popover-surface facet-filter-popover"} placement={select ? "bottom end" : "bottom start"} offset={select ? 6 : 8} UNSTABLE_portalContainer={portalContainer ?? undefined}>
        <Dialog className="facet-filter-dialog" aria-label={select ? label : tf("筛选{name}", { name: label })}>
          {searchField}
          <div className="facet-filter-options">
            {visibleOptions.map((option) => (
              <FacetFilterOption key={option.id} label={<OptionMatch text={option.label} query={query.trim()} />} count={option.count} isDisabled={disallowEmptySelection && selectedValues.length === 1 && selectedValues.includes(option.id) || option.disabled && !selectedValues.includes(option.id)} isSelected={selectedValues.includes(option.id)} onChange={() => toggleOption(option.id)} />
            ))}
            {!visibleOptions.length ? <p className="facet-filter-empty">{t("没有匹配的选项")}</p> : null}
          </div>
          {!select && !disallowEmptySelection && selectedValues.length ? <button type="button" className="facet-filter-clear" onClick={() => onChange([])}>{t("清除此项筛选")}</button> : null}
        </Dialog>
      </Popover>
    </DialogTrigger></FieldInputContext.Provider>
  );
}

export function FacetFilterOption({ label, count, isSelected, isDisabled, onChange }: {
  label: ReactNode;
  count?: number;
  isSelected: boolean;
  isDisabled?: boolean;
  onChange: (selected: boolean) => void;
}) {
  return (
    <Checkbox className="facet-filter-option" isDisabled={isDisabled} isSelected={isSelected} onChange={onChange}>
      <CheckboxIndicator isSelected={isSelected} />
      <span className="facet-option-label">{label}</span>
      {count != null && <span className="facet-option-count">{count}</span>}
    </Checkbox>
  );
}
