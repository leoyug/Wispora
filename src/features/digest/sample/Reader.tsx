import { EditionReader } from "../EditionReader";
import {
  editionId,
  sampleEditions,
  issue,
  photo,
  entries,
  dateLabel,
  meta,
  positionKey,
  type Edition,
  type Entry,
} from "./data";
import { t } from "@/src/i18n/ui";
function story(e: Entry) {
  return { ...e, url: "https://" + e.url, image: photo(e), related: undefined };
}
export function Reader({ edition, cover }: { edition: Edition; cover: React.ReactNode }) {
  const editions = sampleEditions(),
    index = editions.indexOf(edition);
  const existing = new Set(entries(edition).map((e) => e.url));
  const others = editions
    .filter((e) => !e.daily)
    .flatMap(entries)
    .filter((e) => !existing.has(e.url));
  const stripe = others.find((e) => e.name === "Stripe");
  const related = ["Smashing Magazine", "web.dev", "Stefan Judis", "Stripe", "Paper", "Spline", "Readymag"]
    .flatMap((name) => {
      const item = others.find((e) => e.name === name);
      return item ? [story(item)] : [];
    })
    .slice(0, 3);
  return (
    <EditionReader
      cover={cover}
      daily={!!edition.daily}
      title={edition.title}
      issue={issue(edition)}
      meta={"2026 · " + dateLabel(edition) + " · " + meta(edition)}
      intro={edition.intro}
      closing={edition.closing}
      groups={edition.groups.map((g) => ({
        ...g,
        items: g.items.map((e) => ({
          ...story(e),
          related:
            e.related && stripe
              ? { entry: story(stripe), reason: t("两张首页都把光影留在边缘，给标题腾出空间。") }
              : undefined,
        })),
      }))}
      related={related}
      offset={
        editions
          .slice(0, index)
          .filter((e) => !!e.daily === !!edition.daily)
          .flatMap(entries)
          .filter((e) => e.level === "feature").length
      }
      positionKey={positionKey(edition)}
      neighbors={[editions[index + 1], editions[index - 1]].map(
        (e) => e && { issue: issue(e), href: "#digest/" + editionId(e), title: e.title },
      )}
    />
  );
}
