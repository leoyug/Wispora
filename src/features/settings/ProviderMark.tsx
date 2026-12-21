import type { AiProviderId } from "@/src/ai/types";
import { GlobeIcon, SparklesIcon } from "@/src/components/ui/icons";

const marks: Record<Exclude<AiProviderId, "custom">, string> = {
  openai: "openai", glm: "zhipu", doubao: "doubao", siliconflow: "siliconcloud", zenmux: "zenmux",
  deepseek: "deepseek", gemini: "googlegemini", qwen: "qwen", claude: "anthropic",
  ollama: "ollama", openrouter: "openrouter", moonshot: "moonshotai", minimax: "minimax",
};

export function ProviderMark({ provider, ai }: { provider?: AiProviderId; ai: boolean }) {
  const mark = provider && provider !== "custom" && marks[provider];
  if (mark) return <span aria-hidden="true" className="privacy-provider-mark"
    style={{ maskImage: `url("./assets/providers/${mark}.svg")` }} />;
  const Icon = ai ? SparklesIcon : GlobeIcon;
  return <Icon size={20} aria-hidden="true" />;
}
