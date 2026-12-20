import { localDateKey, safeDigestUrl, type ContentDigest, type DigestEntry } from "@/src/domain/digest";
import { t, tf } from "@/src/i18n/ui";
export type Story = {
  id: string;
  name: string;
  url?: string;
  comment?: string;
  description?: string;
  image?: string;
  blob?: Blob;
  level: string;
  related?: { entry: Story; reason: string };
  sourceState?: "active" | "archived" | "deleted";
  savedDate?: string;
};
export type Group = { showCitations?: boolean; title: string; intro?: string; items: Story[] };
export type Neighbor = { issue: string; href: string; title: string };
export function digestStats(d: ContentDigest) {
  const count = d.entries.length;
  return tf(count === 1 ? "1 条收藏 · 约 {minutes} 分钟阅读" : "{count} 条收藏 · 约 {minutes} 分钟阅读", {
    count,
    minutes: Math.max(1, Math.ceil(d.entries.reduce((n, e) => n + e.description.length, 0) / 400)),
  });
}
type SourceStates = ReadonlyMap<string, NonNullable<Story["sourceState"]>>;
export function localStory(e: DigestEntry, level: string, states?: SourceStates): Story {
  return {
    id: e.id,
    sourceState: states?.get(e.id),
    savedDate: localDateKey(e.createdAt),
    name: e.title,
    url: safeDigestUrl(e.url),
    comment: e.description,
    description: e.description,
    image: e.cover.image,
    blob: e.cover.blob,
    level,
  };
}
export function readingGroups(d: ContentDigest, states?: SourceStates): Group[] {
  const current = new Map(d.entries.map((e) => [e.id, e]));
  const past = new Map(d.retrospective.map((e) => [e.id, e]));
  if (d.editorial)
    return d.editorial.groups.map((g) => ({
      title: g.title,
      intro: g.introduction,
      showCitations: !!g.introduction && g.items.length > 1,
      items: g.items.flatMap((item) => {
        const entry = current.get(item.entryId);
        if (!entry) return [];
        const other = item.related && past.get(item.related.entryId);
        return [
          {
            ...localStory(
              entry,
              item.level === "recommendation" ? "compact" : item.level === "title" ? "source" : item.level,
              states,
            ),
            comment: item.level === "title" ? undefined : item.comment || entry.description,
            related:
              other && item.related
                ? { entry: localStory(other, "brief", states), reason: item.related.reason }
                : undefined,
          },
        ];
      }),
    }));
  function withConnection(entry: DigestEntry, index: number) {
    const story = localStory(entry, index ? "compact" : "feature", states);
    const other = d.retrospective.find((e) => e.connection?.currentId === entry.id);
    if (other?.connection) {
      const { term, via } = other.connection;
      const reason =
        via === "tag"
          ? tf("两条收藏都有「{term}」标签。", { term })
          : via === "focus"
            ? tf("两条收藏都与你关注的「{term}」有关。", { term })
            : tf("两条收藏都提到了「{term}」。", { term });
      story.related = { entry: localStory(other, "brief", states), reason };
    }
    return story;
  }
  if (d.kind === "daily" && d.entries.length) {
    return [
      {
        title: t("当日精选"),
        items: d.entries.map(withConnection),
      },
    ];
  }
  return (["website", "article", "follow"] as const).flatMap((kind) => {
    const items = d.entries.filter((e) => e.kind === kind).map(withConnection);
    return items.length ? [{ title: t({ website: "网站", article: "文章", follow: "关注源" }[kind]), items }] : [];
  });
}
