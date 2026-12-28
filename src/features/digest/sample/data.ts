import { issueLabel } from "@/src/i18n/digestIssue";
import { digestRangeLabel } from "@/src/domain/digest";
import { getAppLanguageSnapshot } from "@/src/i18n/language";
import english from "./editions.en.json";
import editions from "./editions.json";
import archive from "../../../../prototypes/ai-digest/index.html?raw";
import { tf } from "@/src/i18n/ui";

// Read only the archived JSON literals. Never run the prototype script in the extension.
function literal<T>(name: string): T {
  const line = archive.split("const " + name + "=")[1]!.split("\n")[0]!;
  return JSON.parse(line) as T;
}
const { items } = literal<{ items: Record<string, string[]> }>("assets");

type Weekly = (typeof editions)[number];
export type Edition = Weekly & { daily?: { day: number; topic: string } };
export const editionId = (e: Edition) => (e.daily ? "daily-" + e.number : String(e.number));
export type Entry = Edition["groups"][number]["items"][number];
export const photo = (entry: Entry) => items[entry.image]?.[2];
export const entries = (edition: Edition) => edition.groups.flatMap((group) => group.items);
export function editionPeriod(edition: Edition) {
  const day = edition.daily?.day ?? 14 - (29 - edition.number) * 7;
  return {
    periodStart: new Date(2026, 11, day).getTime(),
    periodEnd: new Date(2026, 11, day + (edition.daily ? 1 : 7)).getTime(),
  };
}
export function editionRange(edition: Edition) {
  return digestRangeLabel({ kind: edition.daily ? "daily" : "weekly", ...editionPeriod(edition) });
}
export function dateLabel(edition: Edition) {
  if (getAppLanguageSnapshot() === "zh-CN") return edition.date;
  const day = edition.daily?.day ?? 14 - (29 - edition.number) * 7;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).formatRange(
    new Date(2026, 11, day),
    new Date(2026, 11, day + (edition.daily ? 0 : 6)),
  );
}
export const issue = (edition: Edition) => issueLabel(edition.daily ? "daily" : "weekly", sampleEditions().length - sampleEditions().findIndex(item => editionId(item) === editionId(edition)));
export const meta = (edition: Edition) => {
  const count = entries(edition).length;
  return tf("{count} 条收藏 · 约 {minutes} 分钟阅读", { count, minutes: count === 50 ? 5 : Math.ceil(count * 0.45) });
};
// A separate preview can replay the first open without changing the regular demo.
const punchDemo = new URLSearchParams(location.search).get("digestDemo") === "punch";
export const positionKey = (edition: Edition) =>
  (punchDemo ? "digestDemo.punch." : "digestDemo.position.") + editionId(edition);
// Daily previews reuse a short selection of stories from the bilingual archive.
function mixedArchive(weekly: Weekly[], en: boolean) {
  const daily = [
    [
      21,
      "TYPE",
      3,
      3,
      "小字号里的细节",
      "Type at small sizes",
      "把同一句话放进标题、按钮和正文，试试哪套字在小屏幕上依然清楚。",
      "Try the same words in a headline, a button and a paragraph. Which face still reads well on a small screen?",
    ],
    [
      17,
      "PLAY",
      2,
      3,
      "用代码画一条会动的线",
      "A line in motion",
      "从鼠标经过时留下的一串圆开始，今天试着把一段简单的轨迹变成动画。",
      "Start with a trail of circles under the cursor and turn a simple path into an animation.",
    ],
    [
      10,
      "EDIT",
      4,
      2,
      "收藏夹里，哪张图值得留下？",
      "Which images are worth keeping?",
      "今天翻了两个设计图库。挑出最喜欢的三张图，说说它们的构图哪里打动了你。",
      "Browse two design galleries, choose three images and put into words what makes their compositions work.",
    ],
    [
      3,
      "OPEN",
      0,
      2,
      "第一次打开设计工具",
      "Opening a design tool for the first time",
      "空白画布和现成作品，哪种开场更容易让你动手？今天对照看看 Paper 和 Spline。",
      "A blank canvas or a finished scene? Compare the first moments in Paper and Spline.",
    ],
  ] as const;
  const days = daily.map(([day, topic, index, count, zhTitle, enTitle, zhIntro, enIntro], i): Edition => {
    const group = weekly[0]!.groups[index]!;
    return {
      daily: { day, topic },
      number: daily.length - i,
      title: en ? enTitle : zhTitle,
      intro: en ? enIntro : zhIntro,
      date: en ? "Dec " + day : "12 月 " + day + " 日",
      closing: "",
      groups: [{ ...group, items: group.items.slice(0, count) }],
    };
  });
  return [...weekly, ...days].sort((a, b) => editionPeriod(b).periodEnd - editionPeriod(a).periodEnd);
}
const archives = { "zh-CN": mixedArchive(editions, false), "en-US": mixedArchive(english, true) };
export function sampleEditions(): Edition[] {
  return archives[getAppLanguageSnapshot()];
}

if (punchDemo && location.hash === "#digests") {
  const latest = sampleEditions()[0];
  if (latest) localStorage.removeItem(positionKey(latest));
}
// Isolated examples for the settings preview. No personal library items are read here.
export function previewItems(): import("@/src/domain/inspiration").LibraryItem[] {
  const en = getAppLanguageSnapshot() === "en-US";
  const topics: Record<string,string> = {
    w36: en ? "Landing pages" : "落地页设计", a8: en ? "Landing pages" : "落地页设计",
    w53: en ? "CSS animation" : "CSS 动画", "13": en ? "CSS animation" : "CSS 动画",
    w60: en ? "Web typography" : "网页排版", "15": en ? "Web typography" : "网页排版",
  };
  return sampleEditions()
    .filter((e) => !e.daily)
    .flatMap((edition, i) =>
      entries(edition).filter(entry => i === 0 || topics[entry.id]).map((entry, j) => {
        const url = "https://" + entry.url;
        const host = new URL(url).hostname;
        const time = new Date(2026, 11, 18 - i * 7, 12, j).getTime();
        return {
          id: entry.id,
          kind:
            entry.level === "source"
              ? entry.url.split("/").filter(Boolean).length === 1
                ? ("follow" as const)
                : ("article" as const)
              : ("website" as const),
          title: entry.name,
          description: entry.comment,
          originalUrl: url,
          canonicalUrl: url,
          url,
          siteHost: host,
          sourceLabel: host,
          tags: [topics[entry.id] ?? (en ? "Design tools" : "设计工具")],
          tagIds: [],
          isFavorite: false,
          aiStatus: "complete" as const,
          snapshotStatus: "pending" as const,
          savedAt: "",
          snapshotText: "",
          createdAt: time,
          updatedAt: time,
          cover: {
            image: photo(entry),
            label: entry.name,
            background: "var(--color-background-surface)",
            foreground: "var(--color-content-primary)",
            motif: "type" as const,
          },
        };
      }),
    );
}
