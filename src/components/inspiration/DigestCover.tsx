import { DigestCollage } from "./DigestCollage";
import type { ContentDigest } from "@/src/domain/digest";
import { CoverArt } from "./CoverArt";

export function DigestCover({
  digest,
  large = false,
  number,
  archiveLabel,
}: {
  digest: Pick<
    ContentDigest,
    "title" | "entries" | "retrospective" | "coverStyle" | "generatedCover" | "artworkId" | "periodStart" | "periodEnd" | "kind"
  >;
  large?: boolean;
  number?: number;
  archiveLabel?: string;
}) {
  const entries = digest.entries.length ? digest.entries : digest.retrospective;
  const illustrated = entries.filter((e) => e.cover.fileId || e.cover.image || e.cover.blob);
  const [lead] = illustrated;
  if (!number)
    return (
      <div className="digest-cover">
        {lead ? <CoverArt item={lead} large={large} /> : <img src="/assets/covers/inspiration-growth.png" alt="" />}
      </div>
    );
  const tag = entries.flatMap((e) => e.tags).find((t) => /^(?:[a-zA-Z]{2,8}|\p{Script=Han}{2,6})$/u.test(t));
  const topic = tag?.toUpperCase() ?? (archiveLabel ? "DIGEST" : digest.kind === "daily" ? "DAILY" : "WEEKLY");
  return (
    <DigestCollage
      archiveLabel={archiveLabel}
      artwork={digest.generatedCover} artworkId={digest.artworkId}
      art={digest.coverStyle === "art" || (!!archiveLabel && !digest.coverStyle && !!(digest.artworkId || digest.generatedCover))}
      kind={digest.kind}
      number={number}
      topic={topic}
      photos={illustrated.slice(0, 2).map((e) => e.cover)}
      periodStart={digest.periodStart}
      periodEnd={digest.periodEnd}
    />
  );
}
