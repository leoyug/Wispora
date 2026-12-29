import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { aiProviderPresets } from "@/src/ai/presets";
import type { AiProviderId } from "@/src/ai/types";
import { Button } from "@/src/components/ui/Button";
import { PopoverDialog } from "@/src/components/ui/Menu";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import { ChevronDownIcon, PlusIcon, ServerIcon } from "@/src/components/ui/icons";
import { t } from "@/src/i18n/ui";
import "./provider-picker.css";

// Bundled artwork only. ZenMux Icons 0.1.6 except OpenAI, OpenRouter and Ollama (models.dev).
const logos = import.meta.glob<string>("./logos/*.svg", { query: "?raw", import: "default", eager: true });
const brands = {
  openai: ["OpenAI", "openai", "GPT ChatGPT"],
  deepseek: ["DeepSeek", "deepseek", "深度求索"],
  gemini: ["Gemini", "google", "谷歌"],
  claude: ["Anthropic", "anthropic", "Claude"],
  qwen: ["Qwen", "alibaba", "阿里云"],
  moonshot: ["Moonshot", "moonshotai", "月之暗面 Kimi"],
  glm: ["智谱", "zhipuai", "Z.ai Zhipu"],
  doubao: ["火山引擎", "volcengine", "ByteDance Seed"],
  minimax: ["MiniMax", "minimax", "海螺"],
  zenmux: ["ZenMux", "zenmux", "聚合"],
  openrouter: ["OpenRouter", "openrouter", "聚合"],
  siliconflow: ["硅基流动", "siliconflow", "聚合"],
  ollama: ["Ollama", "ollama-cloud", "本地 local"],
  custom: ["自定义服务", "", "compatible 兼容 API"],
} satisfies Record<AiProviderId, [string, string, string]>;
const ids = Object.keys(brands) as AiProviderId[];
const clean = (s: string) => s.toLowerCase().replace(/[\s.()（）_-]/g, "");

function Brand({ id, selected = false, inTrigger = false }: { id: AiProviderId; selected?: boolean; inTrigger?: boolean }) {
  // Avoid duplicate SVG gradient and clip path IDs in the trigger and the open grid.
  const prefix = useId().replace(/[^a-zA-Z0-9_-]/g, "") + "-";
  const [name, file] = brands[id];
  const mark =
    file &&
    logos[`./logos/${file}.svg`]?.replaceAll('id="', 'id="' + prefix).replaceAll("url(#", "url(#" + prefix);
  return (
    <>
      {mark ? (
        <span aria-hidden="true" className="ai-provider-logo" dangerouslySetInnerHTML={{ __html: mark }} />
      ) : selected ? (
        <ServerIcon aria-hidden="true" focusable="false" size={inTrigger ? 18 : 24} strokeWidth={inTrigger ? 1.75 : 1.25} />
      ) : (
        <PlusIcon aria-hidden="true" focusable="false" size={24} />
      )}
      <span>{t(name, "picker")}</span>
    </>
  );
}

interface Props {
  value: AiProviderId;
  onChange: (id: AiProviderId) => void;
}

function Choices({ value, onChange, close }: Props & { close: () => void }) {
  const [query, setQuery] = useState("");
  const grid = useRef<HTMLDivElement>(null),
    search = useRef<HTMLInputElement>(null);
  // Wait for the settings dialog to hand focus over to its popover.
  useEffect(() => {
    const frame = requestAnimationFrame(() => search.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);
  const label = t("搜索服务商");
  const list = ids.filter((id) =>
    [
      id,
      ...brands[id],
      t(brands[id][0], "picker"),
      id === "custom" ? "custom service" : aiProviderPresets[id].label,
    ].some((name) => clean(name).includes(clean(query))),
  );
  function choose(id: AiProviderId) {
    if (id !== value) onChange(id);
    close();
  }
  function navigate(e: KeyboardEvent<HTMLDivElement>) {
    if (e.nativeEvent.isComposing || !grid.current) return;
    const buttons = Array.from(grid.current.querySelectorAll("button"));
    if (e.target === search.current) {
      if (e.key === "Enter") {
        e.preventDefault();
        if (list[0]) choose(list[0]);
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        buttons[0]?.focus();
      }
      return;
    }
    const index = buttons.findIndex((button) => button === e.target);
    if (index < 0) return;
    const cols = getComputedStyle(grid.current).gridTemplateColumns.split(" ").length;
    const steps: Record<string, number> = { ArrowDown: cols, ArrowUp: -cols, ArrowLeft: -1, ArrowRight: 1 };
    const step = steps[e.key];
    if (!step) return;
    e.preventDefault();
    if (index + step < 0) search.current?.focus();
    else buttons[Math.min(index + step, buttons.length - 1)]?.focus();
  }
  return (
    <div onKeyDownCapture={navigate}>
      <header>
        <CompactSearchField
          inputRef={search}
          aria-label={label}
          placeholder={label}
          value={query}
          onChange={setQuery}
        />
      </header>
      <div className="icon-picker-grid" ref={grid}>
        {list.map((id) => (
          <Button key={id} variant="ghost" size="sm" aria-pressed={id === value} onPress={() => choose(id)}>
            <Brand id={id} selected={value === id} />
          </Button>
        ))}
        {!list.length && <p role="status">{t("没有匹配的服务商")}</p>}
      </div>
    </div>
  );
}

export function AiProviderPicker(props: Props) {
  const label = t("服务商");
  return (
    <div className="ai-provider-select select-menu">
      <PopoverDialog
        label={label}
        className="collection-icon-picker ai-provider-picker"
        dialogClassName="form-dialog"
        trigger={
          <Button
            aria-label={label + " " + t(brands[props.value][0], "picker")}
            variant="secondary"
            className="toolbar-trigger select-menu-trigger ai-provider-button"
          >
            <Brand id={props.value} selected inTrigger />
            <ChevronDownIcon className="select-menu-chevron" size={16} aria-hidden="true" />
          </Button>
        }
      >
        {(close) => <Choices {...props} close={close} />}
      </PopoverDialog>
    </div>
  );
}
