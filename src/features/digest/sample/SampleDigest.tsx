import { DigestCollage } from "@/src/components/inspiration/DigestCollage";
import { getAppLanguageSnapshot } from "@/src/i18n/language";
import { digestCardDescription } from "../editionView";
import { issueName } from "../issueArchive";
import { IssueList } from "../IssueList";
import { useLayoutEffect, useState } from "react";

import { editionId, editionRange, sampleEditions, entries, editionPeriod, photo, meta, positionKey } from "./data";
import { normalizeDigestSchedule, readDigestPreference } from "../digestPreferences";
import { Reader } from "./Reader";

const topics: Record<number, string> = {
  29: "DRAW",
  28: "PRINT",
  27: "CODE",
  26: "FIELD",
  25: "TYPE",
  24: "SPACE",
  23: "COLOR",
  22: "READ",
};

function sampleCover(edition: ReturnType<typeof sampleEditions>[number], art: boolean, archiveLabel?: string) {
  return (
    <DigestCollage
      kind={edition.daily ? "daily" : "weekly"}
      {...editionPeriod(edition)}
      archiveLabel={archiveLabel}
      number={edition.number}
      art={art}
      topic={edition.daily?.topic ?? topics[edition.number] ?? "WEEKLY"}
      photos={entries(edition)
        .slice(0, 2)
        .map((entry) => ({ image: photo(entry) }))}
    />
  );
}

export default function SampleDigest({ route }: { route: string }) {
  const [art, setArt] = useState(false);
  useLayoutEffect(() => {
    let active = true;
    void readDigestPreference("digestDemo.schedule")
      .then((value) => {
        if (active) setArt(normalizeDigestSchedule(value).options?.style === "art");
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  const editions = sampleEditions();
  const edition = editions.find((e) => route.split("?")[0] === "#digest/" + editionId(e));
  useLayoutEffect(() => {
    if (edition && localStorage.getItem(positionKey(edition)) === null) {
      localStorage.setItem(positionKey(edition), "0");
    }
  }, [edition]);
  return edition ? (
    <Reader key={editionId(edition)} edition={edition} cover={sampleCover(edition, art)} />
  ) : (
    <History art={art} />
  );
}

// List headlines follow the original sample IDs, independent of archive numbering.
const headlines: Record<string, [string, string]> = {
  "daily-4": ["字号缩小，谁还看得清？", "Can you read the fine print?"],
  "daily-3": ["让鼠标拖出一串圆", "A trail of circles"],
  "daily-2": ["两座图库，挑三张图", "Two galleries, three picks"],
  "daily-1": ["第一笔，从空白还是样板开始？", "Blank page or starter scene?"],
  29: ["一张白纸的 50 种开场", "50 ways to start a blank page"],
  28: ["首屏只露半张图，够吗？", "Half a picture above the fold"],
  27: ["把画笔换成几行代码", "Painting with a few lines of code"],
  26: ["跟着野牛、花园和企鹅散步", "Bison, gardens and penguins"],
  25: ["给标题试几件新衣服", "A fitting room for headlines"],
  24: ["从空间站望向八颗行星", "Eight planets from orbit"],
  23: ["拿掉标志，还认得出它吗？", "Would you know it without the logo?"],
  22: ["读完这一页，留下哪一行？", "Which line is worth keeping?"],
};

function History({ art }: { art: boolean }) {
  const editions = sampleEditions();
  const reader = new URLSearchParams(location.search).get("reader");
  const legacy = reader === "v1";
  const paperVersion = reader === "v2" ? "v2" : "v3";
  return (
    <IssueList
      scope="sample"
      issues={editions.map((e, index) => {
        const key = positionKey(e);
        const number = editions.length - index;
        const names = entries(e).map((entry) => entry.name);
        const screenshot = entries(e).map(photo).find(Boolean);
        const headline = headlines[editionId(e)];
        return {
          id: editionId(e),
          number,
          date: editionRange(e),
          names,
          title: headline?.[getAppLanguageSnapshot() === "en-US" ? 1 : 0] ?? e.title,
          introduction: digestCardDescription(names, e.intro),
          original: [e.title, e.intro],
          metadata: meta(e),
          positionKey: legacy ? key : key + "." + paperVersion,
          unread: localStorage.getItem(key) === null && (e.daily ? e.number >= 3 : e.number >= 27),
          cover: screenshot ? <div className="digest-cover"><img src={screenshot} alt="" /></div> : sampleCover(e, art, issueName(number)),
        };
      })}
    />
  );
}
