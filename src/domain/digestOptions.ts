import { z } from "zod";
import { digestPromptLimit } from "./digestPrompts";
const prompt = z.string().trim().min(1).max(digestPromptLimit).optional().catch(undefined);
export const digestOptions = z.object({
  style: z.enum(["collage", "art"]).catch("collage"),
  length: z.enum(["brief", "standard", "rich"]).catch("standard"),
  voice: z.enum(["friendly", "neutral", "editor"]).catch("friendly"),
  language: z.enum(["auto", "zh", "en"]).catch("auto"),
  imageModel: z.string().trim().min(1).max(256).catch("gpt-image-2.5-flare"),
  generation: z.enum(["local", "ai"]).catch("local"),
  includePast: z.boolean().catch(true),
  wholeIssue: z.boolean().catch(false),
  automatic: z.boolean().catch(false),
  ai: z.boolean().catch(false),
  vision: z.boolean().catch(false),
  kinds: z
    .array(z.enum(["website", "article", "follow"]))
    .min(1)
    .catch(["website", "article", "follow"]),
  headlinePrompt: prompt,
  leadPrompt: prompt,
  itemPrompt: prompt,
  focus: z.string().max(300).catch(""),
});
export type DigestOptions = z.infer<typeof digestOptions>;
export const defaultDigestOptions = digestOptions.parse({});
