export const presets = ["系统", "Raycast", "少数派", "Linear", "Medium"] as const;
export type Language = "zh" | "en";
export type ReaderChoice = { font: string; preset: (typeof presets)[number]; resetSize: boolean };
export const initialReader: ReaderChoice = { font: "auto", preset: "系统", resetSize: false };

export function normalizeReader(value: unknown): ReaderChoice {
  const raw = value as Partial<ReaderChoice> | null;
  return {
    font: typeof raw?.font === "string" && raw.font !== "serif" ? raw.font : "auto",
    preset: raw?.preset && presets.includes(raw.preset) ? raw.preset : "系统",
    resetSize: raw?.resetSize === true,
  };
}

export function bodyLanguage(text: string, fallback: Language): Language {
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return han + latin < 20 ? fallback : han * 3 >= latin ? "zh" : "en";
}

// Until preset metrics arrive, every preset uses the system font.
export function presetFont(_preset: ReaderChoice["preset"], _language: Language): string {
  return "system";
}

export function readerSelection(choice: ReaderChoice, language: Language, family = presetFont(choice.preset, language)) {
  return choice.font === "auto"
    ? { font: family, preset: choice.preset }
    : { font: choice.font, preset: undefined };
}

// Existing sizes survive font changes. Only a preset or reset takes over sizing.
export function readerLayout(choice: ReaderChoice, legacySize: string) {
  const size = choice.resetSize ? "normal" : legacySize;
  return { size, canReset: size !== "normal" || choice.font !== "auto" || choice.preset !== initialReader.preset };
}
