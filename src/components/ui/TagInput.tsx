import { OptionMatch } from "./OptionMatch";
import { uniqueOption } from "./uniqueOption";
import { Badge } from "./Badge";
import { useEffect, useLayoutEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import type { Tag } from "@/src/domain/inspiration";
import { t, tf } from "@/src/i18n/ui";

interface TagInputProps {
  label: string;
  tags: string[];
  options: (Pick<Tag, "id" | "name" | "updatedAt"> & { hint?: string })[];
  inputName?: string;
  collections?: boolean;
  locked?: string[];
  onChange: (tags: string[]) => void;
  placement?: "auto" | "bottom" | "inline";
  closeOnSelect?: boolean;
  revealBelowOnOpen?: boolean;
  autoFocus?: boolean;
}

const normalizeTag = (value: string) => value.trim().replace(/^#/, "").normalize("NFKC");
const revealSpaceProperty = "--tag-input-reveal-space";
const detailRevealRoom = 200;

export function TagInput({
  label,
  tags,
  options,
  onChange,
  placement = "auto",
  closeOnSelect = false,
  revealBelowOnOpen = false,
  autoFocus = false,
  inputName,
  collections = false,
  locked,
}: TagInputProps) {
  const inline = placement === "inline";
  const listId = useId();
  const normalize = collections ? (value: string) => value.trim() : normalizeTag;
  const keyOf = (row: { id: string; name: string }) => (collections ? row.id : row.name);
  const labelOf = (key: string) => (collections ? (options.find((row) => row.id === key)?.name ?? key.slice(4)) : key);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(inline && autoFocus);
  const [cursor, setActiveIndex] = useState(-1);
  const [hoveredIndex, setHoveredIndex] = useState(-1);
  const [popoverStyle, setPopoverStyle] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
    maxHeight: number;
  }>();
  const available = useMemo(() => options.filter((option) => !tags.includes(keyOf(option))), [options, tags, collections]);
  const recent = useMemo(
    () => (collections ? [] : [...available].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4)),
    [available, collections],
  );
  const matches = useMemo(() => {
    const needle = normalize(query).toLocaleLowerCase("zh-CN");
    if (!needle) return [];
    const rows = available.filter((option) => option.name.toLocaleLowerCase("zh-CN").includes(needle));
    const exact = rows.findIndex((row) => row.name === normalize(query));
    if (exact > 0) rows.unshift(...rows.splice(exact, 1));
    return rows;
  }, [available, query]);
  const draft = collections ? "new:" + normalize(query) : normalize(query);
  const canCreate =
    Boolean(normalize(query)) &&
    !tags.includes(draft) &&
    !(collections && tags.some((key) => key.startsWith("new:"))) &&
    !options.some((option) => normalize(option.name) === normalize(query));
  const actionable = query.trim()
    ? [...(canCreate ? [draft] : []), ...matches.map(keyOf)]
    : [...recent.map(keyOf), ...available.map(keyOf)];
  const activeIndex = !open ? -1 : cursor < 0 && actionable.length ? 0 : cursor;
  const portalHost =
    rootRef.current?.closest(".detail-modal, .form-modal") ?? rootRef.current?.closest(".capture-overlay-root") ?? document.body;

  useLayoutEffect(() => {
    const control = inputRef.current?.parentElement;
    if (!open || inline || !control) return;
    const position = () => {
      const rect = control.getBoundingClientRect();
      const gap = 6;
      const viewportPadding = 8;
      const roomBelow = window.innerHeight - rect.bottom - viewportPadding;
      const roomAbove = rect.top - viewportPadding;
      const optionCount = query.trim() ? matches.length + (canCreate ? 1 : 0) : recent.length + available.length;
      const sectionHeight = query.trim() ? 16 : (recent.length ? 32 : 0) + (available.length ? 32 : 0);
      const desiredHeight = Math.min(320, Math.max(54, optionCount * 38 + sectionHeight + 16));
      const placeAbove = placement === "auto" && roomBelow < Math.min(150, desiredHeight + gap) && roomAbove > roomBelow;
      const maxHeight = Math.min(320, Math.max(54, placeAbove ? roomAbove - gap : roomBelow - gap));
      setPopoverStyle({
        left: rect.left,
        ...(placeAbove ? { bottom: window.innerHeight - rect.top + gap } : { top: rect.bottom + gap }),
        width: rect.width,
        maxHeight,
      });
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(control);
    const modal = control.closest(".form-modal, .detail-modal");
    modal?.addEventListener("animationend", position);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      modal?.removeEventListener("animationend", position);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [available.length, canCreate, matches.length, open, inline, placement, query, recent.length, tags.length]);

  useEffect(() => {
    const popover = popoverRef.current;
    if (!open || !popover) return;
    const containWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      popover.scrollTop = Math.max(0, Math.min(popover.scrollHeight - popover.clientHeight, popover.scrollTop + event.deltaY));
    };
    popover.addEventListener("wheel", containWheel, { passive: false, capture: true });
    return () => popover.removeEventListener("wheel", containWheel, { capture: true });
  }, [open, popoverStyle]);

  useEffect(
    () => () => {
      if (revealBelowOnOpen) rootRef.current?.closest<HTMLElement>(".detail-scroll")?.style.removeProperty(revealSpaceProperty);
    },
    [revealBelowOnOpen],
  );

  const closeMenu = () => {
    if (revealBelowOnOpen) rootRef.current?.closest<HTMLElement>(".detail-scroll")?.style.removeProperty(revealSpaceProperty);
    setOpen(false);
  };

  const add = (name: string) => {
    const next = normalize(name);
    if (!next || tags.includes(next)) return;
    onChange([...tags, next]);
    setQuery("");
    setActiveIndex(-1);
    setHoveredIndex(-1);
    inputRef.current?.focus();
    setOpen(!closeOnSelect);
  };
  const openMenu = () => {
    if (revealBelowOnOpen) {
      const scroller = rootRef.current?.closest<HTMLElement>(".detail-scroll");
      const root = rootRef.current;
      if (scroller && root) {
        scroller.style.removeProperty(revealSpaceProperty);
        const scrollerRect = scroller.getBoundingClientRect();
        const rootRect = root.getBoundingClientRect();
        const roomBelow = scrollerRect.bottom - rootRect.bottom - 6;
        const requiredShift = Math.max(0, detailRevealRoom - roomBelow);
        const targetScrollTop = scroller.scrollTop + requiredShift;
        const availableScrollTop = scroller.scrollHeight - scroller.clientHeight;
        const requiredSpace = Math.max(0, Math.ceil(targetScrollTop - availableScrollTop));
        if (requiredSpace > 0) scroller.style.setProperty(revealSpaceProperty, `${requiredSpace}px`);
        if (requiredShift > 0)
          requestAnimationFrame(() => {
            scroller.scrollTop = targetScrollTop;
          });
      }
    }
    setActiveIndex(-1);
    setOpen(true);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setHoveredIndex(-1);
      const current = activeIndex;
      setActiveIndex(
        event.key === "ArrowDown"
          ? Math.min(actionable.length - 1, current + 1)
          : current < 0
            ? actionable.length - 1
            : Math.max(0, current - 1),
      );
    } else if (event.key === "Enter" && (query.trim() || activeIndex >= 0)) {
      event.preventDefault();
      const exact = collections && cursor < 0 ? uniqueOption(options, query) : undefined;
      if (exact === null) {
        setOpen(true);
        return;
      }
      const selected = exact ?? actionable[activeIndex < 0 ? 0 : activeIndex];
      if (!selected) return;
      add(selected);
    } else if (event.key === "Backspace" && !query && tags.length && !locked?.includes(tags[tags.length - 1]!)) {
      onChange(tags.slice(0, -1));
    } else if (event.key === "Escape" && open) {
      event.stopPropagation();
      closeMenu();
    }
  };

  useEffect(() => {
    if (open && activeIndex >= 0) popoverRef.current?.querySelector(".is-active")?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, query]);

  const option = (key: string, index: number, text: string, hint?: string) => (
    <button
      key={index + ":" + key}
      type="button"
      role="option"
      tabIndex={-1}
      id={listId + "-" + index}
      aria-selected={activeIndex === index}
      className={activeIndex === index && hoveredIndex < 0 ? "is-active" : hoveredIndex === index ? "is-hovered" : undefined}
      onMouseMove={() => setHoveredIndex(index)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => add(key)}
    >
      <OptionMatch text={text} query={normalize(query)} />
      {hint && <small> · {hint}</small>}
    </button>
  );

  // Keep the form stable while filtering, but avoid a tall empty panel for small catalogs.
  const inlineRows = options.length + (collections ? 0 : Math.min(4, options.length));
  const suggestions = open ? (
    <div
      ref={popoverRef}
      className="tag-input-popover"
      data-floating={inline ? undefined : ""}
      id={listId}
      role="listbox"
      style={inline ? { maxHeight: 64 + inlineRows * 38 } : popoverStyle}
      onMouseLeave={() => setHoveredIndex(-1)}
    >
      {query.trim() ? (
        <>
          {canCreate &&
            option(
              draft,
              0,
              collections ? tf("创建新灵感集“{name}”", { name: normalize(query) }) : t("创建新标签“") + normalize(query) + "”",
            )}
          {matches.map((row, index) => option(keyOf(row), index + Number(canCreate), row.name, row.hint))}
          {!matches.length && !canCreate ? <p>{t(collections ? "没有可添加的灵感集" : "没有可添加的标签")}</p> : null}
        </>
      ) : (
        <>
          {recent.length ? (
            <>
              <span>{t("最近使用")}</span>
              {recent.map((row, index) => option(keyOf(row), index, row.name, row.hint))}
            </>
          ) : null}
          {available.length ? (
            <>
              <span>{t(collections ? "所有灵感集" : "所有标签")}</span>
              {available.map((row, index) => option(keyOf(row), recent.length + index, row.name, row.hint))}
            </>
          ) : (
            <p>
              {t(
                collections
                  ? options.length
                    ? "没有可添加的灵感集"
                    : "暂无灵感集，输入名称即可创建"
                  : "暂无已有标签，输入文字即可创建",
              )}
            </p>
          )}
        </>
      )}
    </div>
  ) : null;

  return (
    <div
      className="tag-input"
      ref={rootRef}
      onBlur={(event) => {
        if (!inline && !rootRef.current?.contains(event.relatedTarget as Node)) closeMenu();
      }}
    >
      <span className="tag-input-label">{label}</span>
      <div
        className="tag-input-control"
        onClick={() => {
          if (document.activeElement === inputRef.current) openMenu();
          else inputRef.current?.focus();
        }}
      >
        {tags.map((tag) => (
          <Badge
            key={tag}
            className="tag-input-chip"
            removable={!locked?.includes(tag)}
            aria-label={tf(collections ? "移除灵感集 {name}" : "移除标签 {name}", { name: labelOf(tag) })}
            onPress={
              locked?.includes(tag)
                ? undefined
                : (event) => {
                    event.stopPropagation();
                    onChange(tags.filter((item) => item !== tag));
                  }
            }
          >
            {labelOf(tag)}
          </Badge>
        ))}
        <input
          name={inputName}
          ref={inputRef}
          autoFocus={autoFocus}
          value={query}
          onFocus={openMenu}
          onChange={(event) => {
            setQuery(event.target.value);
            setHoveredIndex(-1);
            setActiveIndex(-1);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          placeholder={tags.length ? t("继续添加") : t(collections ? "搜索灵感集" : "添加标签")}
          aria-label={label}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && activeIndex >= 0 ? listId + "-" + activeIndex : undefined}
          role="combobox"
        />
      </div>
      {inline ? suggestions : popoverStyle && suggestions ? createPortal(suggestions, portalHost) : null}
    </div>
  );
}

// Free-form keywords share the tag control without creating library tags.
export function KeywordInput({ label, placeholder, defaultValue, maxLength, onChange }: {
  label: string;
  placeholder: string;
  defaultValue: string;
  maxLength: number;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [committed, setCommitted] = useState(() => [...new Set(defaultValue.split(/[\s,，、]+/).filter(Boolean))]);
  const publish = (tags: string[], text: string) => {
    const unique = [...new Set(tags.filter(Boolean))];
    setCommitted(unique);
    setQuery(text);
    onChange([...new Set([...unique, text].filter(Boolean))].join(" "));
  };
  const split = (text: string, finish = false) => {
    const parts = text.split(/[\s,，、]+/);
    const tail = finish ? "" : parts.pop() ?? "";
    publish([...committed, ...parts], tail);
  };
  return (
    <div className="tag-input-control" onClick={() => input.current?.focus()}>
      {committed.map((word) => (
        <Badge key={word} className="tag-input-chip" removable aria-label={tf("移除关键词 {name}", { name: word })}
          onPress={() => publish(committed.filter((item) => item !== word), query)}>
          {word}
        </Badge>
      ))}
      <input ref={input} aria-label={label} placeholder={committed.length ? t("继续添加") : placeholder}
        maxLength={Math.max(0, maxLength - committed.join(" ").length - Number(!!committed.length))}
        value={query}
        onChange={(event) => {
          if ((event.nativeEvent as InputEvent).isComposing) setQuery(event.target.value);
          else split(event.target.value);
        }}
        onCompositionEnd={(event) => split(event.currentTarget.value)}
        onBlur={() => { if (query) split(query, true); }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key === "Enter") {
            event.preventDefault();
            split(query, true);
          } else if (event.key === "Backspace" && !query) publish(committed.slice(0, -1), "");
        }}
      />
    </div>
  );
}
