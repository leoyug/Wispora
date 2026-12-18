import { digestRangeLabel } from "@/src/domain/digest";
import { getAppLanguageSnapshot } from "@/src/i18n/language";
import editions from "./editions.json";
import archive from "../../../../prototypes/ai-digest/index.html?raw";
import { tf } from "@/src/i18n/ui";
import "./sample.css";

// Read only the archived JSON literals. Never run the prototype script in the extension.
function literal<T>(name: string): T {
  const line = archive.split("const " + name + "=")[1]!.split("\n")[0]!;
  return JSON.parse(line) as T;
}
const { items } = literal<{ items: Record<string, string[]> }>("assets");
export const voices = literal<Record<string, string[]>>("voices");
export const covers = import.meta.glob<string>("./*.jpg", { eager: true, import: "default" });
export const cover = (number: number | string) => covers["./" + number + ".jpg"]!;
export type Edition = (typeof editions)[number];
export type Entry = Edition["groups"][number]["items"][number];
export const photo = (entry: Entry) => items[entry.image]?.[2];
export const entries = (edition: Edition) => edition.groups.flatMap((group) => group.items);
export function editionRange(edition: Edition) {
  const day = 14 - (29 - edition.number) * 7;
  return digestRangeLabel({
    kind: "weekly",
    periodStart: new Date(2026, 11, day).getTime(),
    periodEnd: new Date(2026, 11, day + 7).getTime(),
  });
}
export function dateLabel(edition: Edition) {
  if (getAppLanguageSnapshot() === "zh-CN") return edition.date;
  const day = 14 - (29 - edition.number) * 7;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).formatRange(
    new Date(2026, 11, day),
    new Date(2026, 11, day + 6),
  );
}
export const issue = (edition: Edition) => tf("第 {number} 期", { number: String(edition.number).padStart(3, "0") });
export const meta = (edition: Edition) => {
  const count = entries(edition).length;
  return tf("{count} 条收藏 · 约 {minutes} 分钟阅读", { count, minutes: count === 50 ? 5 : Math.ceil(count * 0.45) });
};
export const positionKey = (edition: Edition) => "digestDemo.position." + edition.number;
export { editions };
