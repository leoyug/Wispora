import type { Preferences } from "./preferences";
import type { DigestOptions } from "@/src/domain/digestOptions";
import type { ModelLimits } from "./types";

type Task =
  | { kind: "analysis"; preferences: Preferences }
  | { kind: "digest"; length: DigestOptions["length"]; payload: unknown }
  | { kind: "vision"; language: string };

type Target = { endpoint: string; model: string; limits?: ModelLimits; maxTokens?: number };

// Estimate only the serialized material actually sent. The low-detail image is
// accounted for separately: its base64 representation is not a text prompt.
function estimate(text: string) {
  let ascii = 0;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) < 128) ascii++;
  return Math.ceil(ascii / 3 + (text.length - ascii) * 1.5);
}

function visibleTokens(task: Task) {
  if (task.kind === "vision") return task.language === "zh" ? 320 : 224;
  if (task.kind === "analysis") {
    const p = task.preferences;
    return 128 + (p.description ? { short: 160, medium: 288, long: 480 }[p.length] : 0) + (p.tags ? 224 : 0);
  }
  const data = task.payload as { topics?: unknown[]; current?: unknown[]; past?: unknown[] };
  if (data.topics) return 1024 + data.topics.length * 48;
  const perEntry = { brief: 128, standard: 224, rich: 352 }[task.length];
  return 1024 + perEntry * ((data.current?.length ?? 0) + (data.past?.length ?? 0));
}

// Never replay a billed request. Keep only a numeric hint for the next
// invocation, scoped to this browser session, endpoint, model and operation.
export async function outputBudget(target: Target, task: Task, prompt: string) {
  return (await prepareBudget(target, task))(prompt);
}

async function prepareBudget(target: Target, task: Task) {
  const storage = typeof browser === "undefined" ? undefined : browser.storage?.session;
  const stage = task.kind === "digest" && task.payload && typeof task.payload === "object" && "topics" in task.payload
    ? "plan" : task.kind;
  const scope = JSON.stringify([target.endpoint, target.model, stage]);
  const key = storage && "wispora.output." + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(scope)))).join(".");
  const previous = key ? (await storage.get(key).catch(() => ({} as Record<string, unknown>)))[key] : undefined;
  const learned = typeof previous === "number" && Number.isSafeInteger(previous) ? previous : 0;
  return (prompt: string, window = Infinity) => {
    const limits = target.limits;
    const input = estimate(prompt) + 96 + (task.kind === "vision" ? 512 : 0);
    const visible = visibleTokens(task);
    const reasoning = limits?.reasoning ?? /(?:^|\/)(?:gpt-[5-9]|o[1-9]|.*reasoner|.*-thinking)/i.test(target.model);
    const base = visible + Math.ceil(Math.sqrt(input) * 5);
    // Existing provider presets reserve room for hidden reasoning. A catalog
    // limit is a ceiling, not an instruction to spend the entire model window.
    const reserve = Math.max(target.maxTokens ?? 0, reasoning ? Math.max(1024, base) : 0);
    const remaining = window - input;
    const ceiling = Math.min(limits?.output ?? 32768, (limits?.context ?? Infinity) - input);
    const desired = Math.min(ceiling, Math.max(learned, Math.ceil((base + reserve) / 64) * 64));
    if (remaining < Math.min(desired, Math.floor(window / 3))) return null;
    const tokens = Math.min(desired, remaining);
    if (tokens < 16) return null;
    return {
      tokens,
      async observe(reason: unknown, used?: number) {
        const truncated = reason === "length" || reason === "max_tokens" || reason === "max_output_tokens";
        // Completion usage includes invisible reasoning on some providers. Leave
        // headroom next time even if this particular response just fit.
        const nearLimit = reason === "stop" && typeof used === "number" && used >= tokens * 0.85 && used <= tokens;
        if (key && tokens < ceiling && (truncated || nearLimit)) {
          const next = Math.min(ceiling, Math.ceil(tokens * (truncated ? 2 : 1.25)));
          await storage.set({ [key]: next }).catch(() => {});
        }
        return truncated;
      },
    };
  };
}

// Avoid cutting surrogate pairs. Each gap marks a discontinuity in the source.
function sampleText(text: string, size: number) {
  if (size >= text.length) return text;
  const width = Math.floor(size / 3);
  const middle = Math.floor((text.length - width) / 2);
  const boundary = (index: number) => {
    const code = text.charCodeAt(index);
    return code >= 0xdc00 && code <= 0xdfff ? index - 1 : index;
  };
  return [
    text.slice(0, boundary(width)),
    text.slice(boundary(middle), boundary(middle + width)),
    text.slice(boundary(text.length - width)),
  ].join("\n[…]\n");
}

export async function fitAnalysisText(target: Target, preferences: Preferences, text: string,
  serialize: (pageText: string) => string) {
  const context = target.limits?.context ?? (16384 + (target.maxTokens ?? 0));
  // Allow for tokenizer differences. Measure the complete serialized prompt,
  // including instructions, excerpt, existing tags and structured output schema.
  const available = Math.floor(context * 0.9);
  const calculate = await prepareBudget(target, { kind: "analysis", preferences });
  const fit = (pageText: string) => {
    const budget = calculate(serialize(pageText), available);
    return budget ? { pageText, budget } : null;
  };
  const full = fit(text);
  if (full || !text) return full;
  let low = 12, high = Math.min(text.length - 1, available * 3);
  let best = null;
  while (low <= high) {
    const size = Math.floor((low + high) / 2);
    const candidate = fit(sampleText(text, size));
    if (candidate) {
      best = candidate;
      low = size + 1;
    } else high = size - 1;
  }
  return best;
}
