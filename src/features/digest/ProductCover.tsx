import type { ContentDigest, DigestEntry } from "@/src/domain/digest";
import { useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CoverArt } from "@/src/components/inspiration/CoverArt";
import { DigestCover } from "@/src/components/inspiration/DigestCover";
import { digestRepository } from "@/src/db/digestRepository";
import { issueName, productCandidates, representativeProduct } from "./issueArchive";

export function ProductCover({
  digest,
  number,
  children,
}: {
  digest: ContentDigest;
  number: number;
  children?: (cover: ReactNode, source?: DigestEntry) => ReactNode;
}) {
  const preview = useLiveQuery(() => digestRepository.productPreview(productCandidates(digest)), [digest]);
  const product = preview ?? representativeProduct(digest);
  const [failed, setFailed] = useState<string>();
  const source = product && failed !== product.id ? product : undefined;
  const cover = source ? (
    <div className="digest-cover">
      <CoverArt
        item={source}
        screenshot={source.cover.source === "screenshot"}
        onUnavailable={() => setFailed(source.id)}
      />
    </div>
  ) : (
    <DigestCover digest={digest} archiveLabel={issueName(number)} number={number} />
  );
  return children ? children(cover, source) : cover;
}
