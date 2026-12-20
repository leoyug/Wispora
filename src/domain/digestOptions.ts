import { z } from "zod";
export const digestOptions = z.object({
  style: z.enum(["collage", "art"]).catch("collage"),
  length: z.enum(["brief", "standard", "rich"]).catch("standard"),
  voice: z.enum(["friendly", "neutral", "editor"]).catch("friendly"),
  language: z.enum(["auto", "zh", "en"]).catch("auto"),
  imageModel: z.string().trim().min(1).max(256).catch("gpt-image-2.5-flare"),
  generation: z.enum(["local", "ai"]).catch("local"),
  includePast: z.boolean().catch(true),
  automatic: z.boolean().catch(false),
  ai: z.boolean().catch(false),
  vision: z.boolean().catch(false),
  kinds: z
    .array(z.enum(["website", "article", "follow"]))
    .min(1)
    .catch(["website", "article", "follow"]),
  focus: z.string().max(300).catch(""),
});
export type DigestOptions = z.infer<typeof digestOptions>;
export const defaultDigestOptions = digestOptions.parse({});
