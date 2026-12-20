import { useId } from "react";

// The archived artwork includes a printed number. Reuse the paper just above it
// so the new folio can be typeset without modifying the source artwork.
export function IssueCover({ src, number }: { src: string; number: number }) {
  const id = useId();
  return (
    <svg aria-hidden="true" className="issue-cover" viewBox="0 0 984 600" preserveAspectRatio="xMidYMid slice">
      <defs>
        <clipPath id={id}>
          <rect x="838" y="50" width="107" height="38" />
        </clipPath>
      </defs>
      <image href={src} width="984" height="600" />
      <g clipPath={"url(#" + id + ")"}>
        <image href={src} y="-42" width="984" height="600" />
      </g>
      <text x="934" y="77" textAnchor="end" fontSize="25" fontWeight="600" fill="var(--color-neutral-900)">
        NO.{number}
      </text>
    </svg>
  );
}
