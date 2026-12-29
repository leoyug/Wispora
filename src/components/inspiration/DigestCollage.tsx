import { useId, useState } from "react";
import { useViewportImage } from "./useViewportImage";
import { localDateKey, type ContentDigest, type DigestEntry } from "@/src/domain/digest";
import { useLocalImage } from "./CoverArt";

// Artwork pigments from the eight archived editions, independent of the UI theme.
const prints = [
  ["#d5e9e8", "#18625e", "#c43e29", "#ffe7a5", "#002e29"],
  ["#fff0d2", "#ef491c", "#dc3817", "#163e2c", "#59230e"],
  ["#d6d4ff", "#3933bd", "#4426be", "#d4f6b4", "#251852"],
  ["#daebc6", "#277650", "#b42e49", "#f9ca42", "#103b26"],
  ["#ffe0bd", "#ae4f1a", "#254da0", "#ffcf3e", "#4c2710"],
  ["#c8e5ff", "#2148b6", "#204c89", "#ffd183", "#102e54"],
  ["#ffcfb1", "#b12f67", "#b52264", "#ffcf58", "#52152d"],
  ["#f6d8e1", "#93305e", "#106154", "#ffd3a6", "#481e36"],
] as const;

const monthLabel = new Intl.DateTimeFormat("en-US", { month: "short" });

type Photo = Pick<DigestEntry["cover"], "image" | "blob" | "fileId">;

function Print({ photo, small = false, daily = false }: { photo?: Photo; small?: boolean; daily?: boolean }) {
  const preview = useViewportImage(photo?.fileId);
  const local = useLocalImage(photo?.blob ?? preview.blob);
  const src = photo?.image ?? local;
  const [failed, setFailed] = useState<string>();
  const [w, h] = small ? [335, 228] : [541, 342];
  const placement = daily
    ? "translate(336 137) rotate(5) scale(.915) translate(270.5 171)"
    : small ? "translate(762.5 354) rotate(4)" : "translate(497 303) rotate(-3)";
  return (
    <g ref={photo?.fileId ? preview.ref : undefined} transform={placement}>
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        fill="#fffef7"
        style={{ filter: "drop-shadow(0px 2px 1.5px #241f141c) drop-shadow(0px 7px 8px #241f142b)" }}
      />
      <svg x={7 - w / 2} y={7 - h / 2} width={w - 14} height={h - 14} overflow="hidden">
        {src && src !== failed ? (
          <image
            href={src}
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMin slice"
            onError={() => setFailed(src)}
          />
        ) : (
          <image
            href={small ? "/assets/covers/inspiration-spark-ignition.png" : "/assets/covers/inspiration-growth.png"}
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMid slice"
          />
        )}
      </svg>
    </g>
  );
}

type Props = Pick<ContentDigest, "kind" | "periodStart" | "periodEnd"> & {
  number: number;
  archiveLabel?: string;
  topic: string;
  photos: Photo[];
  art?: boolean;
  artwork?: string;
  artworkId?: string;
};

// Local print compositions from prototypes/ai-digest. Keep the artwork stable on reread.
function Artwork({ variant }: { variant: number }) {
  const [paper, , primary, accent] = prints[variant]!;
  const repeat = (n: number, draw: (i: number) => React.ReactNode) => Array.from({ length: n }, (_, i) => draw(i));
  switch (variant) {
    case 2:
      return repeat(23, (i) => (
        <ellipse
          key={i}
          cx={70 + 39 * i}
          cy={305 + 108 * Math.sin(i * 0.29)}
          rx="101"
          ry="246"
          fill={i % 2 ? paper : primary}
          transform={`rotate(28 ${70 + 39 * i} 305)`}
        />
      ));
    case 3:
      return repeat(8, (i) => (
        <ellipse
          key={i}
          cx={135 + i * 104}
          cy={320 + Math.sin(i) * 88}
          rx="80"
          ry="265"
          transform={`rotate(${i * 12 - 42} ${135 + i * 104} 305)`}
          fill={i === 5 ? accent : primary}
        />
      ));
    case 4:
      return repeat(54, (i) => (
        <path
          key={i}
          d={`M-20 ${90 + i * 7} Q390 ${880 - i * 18} 540 300 T1030 ${20 + i * 12}`}
          stroke={i < 27 ? primary : accent}
          strokeWidth="6"
          fill="none"
        />
      ));
    case 5:
      return repeat(15, (i) => (
        <circle key={i} cx={380 + i * 29} cy={680 - 33 * i} r={598 - i * 33} fill={[primary, accent, paper][i % 3]} />
      ));
    case 6:
      return repeat(18, (i) => (
        <rect
          key={i}
          x={40 + i * 28}
          y={-210 + 28 * i}
          width={950 - i * 54}
          height={950 - i * 54}
          rx="65"
          transform={`rotate(${i * 5} 500 305)`}
          fill={[paper, primary, accent][i % 3]}
        />
      ));
    default:
      return repeat(36, (i) => (
        <circle
          key={i}
          cx={50 + (i % 9) * 113}
          cy={60 + Math.floor(i / 9) * 162}
          r={28 + 27 * Math.sin(i * 0.7)}
          fill={i % 7 ? primary : accent}
        />
      ));
  }
}

export function DigestCollage({ archiveLabel, artwork: inline, artworkId, art, kind, number, topic, photos, periodStart, periodEnd }: Props) {
  const id = useId();
  // Anchor the sequence at the reference issue and wrap in both directions.
  const offset = (29 - number) % prints.length;
  const variant = offset < 0 ? offset + prints.length : offset;
  const [paper, stripe, petal, heart, ink] = prints[variant]!;
  const preview = useViewportImage(artworkId);
  const url = useLocalImage(preview.blob);
  const artwork = inline ?? url;
  const daily = kind === "daily";
  const start = localDateKey(periodStart);
  const end = localDateKey(periodEnd - 1);
  const date = start === end ? start.slice(5) : start.slice(5) + " — " + end.slice(5);
  const year = start.slice(0, 4) === end.slice(0, 4) ? start.slice(0, 4) : start.slice(0, 4) + " / " + end.slice(0, 4);
  const petals = 6 + variant;
  const month = monthLabel.format(periodStart).toUpperCase();
  const label = topic + "    /    " + year;
  // Allow longer tags and weeks spanning two calendar years to widen the paper strip.
  const labelWidth = 177 + (topic.length - 4) * 16 + (year.length - 4) * 14 + (topic.match(/\p{Script=Han}/gu)?.length ?? 0) * 9;
  // Vary the paper by issue, never by render or browsing session.
  const print = (number + variant * 2) % 3;
  const needsBacking = !!artwork || variant !== 1;
  const artBounds = daily ? { x: 330, y: 114, width: 600, height: 366 } : { x: 0, y: 0, width: 984, height: 600 };
  return (
    <svg ref={artworkId ? preview.ref : undefined} aria-hidden="true" className="digest-collage" viewBox="0 0 984 600" fill="var(--color-neutral-900)">
      <defs>
        <linearGradient id={id + "wash"} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="689" y2="564" gradientTransform={`rotate(${print * 120} 492 300)`}>
          <stop stopColor="white" stopOpacity=".44" />
          <stop offset=".55" stopColor={stripe} stopOpacity=".115" />
          <stop offset="1" stopColor={stripe} stopOpacity="0" />
        </linearGradient>
        <pattern id={id + "grain"} width="160" height="160" patternUnits="userSpaceOnUse">
          <image href="/assets/covers/digest/grain.svg" width="160" height="160" />
        </pattern>
        <radialGradient id={id + "tint"}>
          <stop stopColor={stripe} stopOpacity=".21" />
          <stop offset="1" stopColor={stripe} stopOpacity="0" />
        </radialGradient>
        {!art && (
          <filter id={id + "ink"} colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed={variant + 7} result="fibres" />
            <feDisplacementMap in="SourceGraphic" in2="fibres" scale={daily ? 2 : 6} xChannelSelector="R" yChannelSelector="G" result="print" />
            <feTurbulence type="fractalNoise" baseFrequency=".32" numOctaves="2" seed={variant + 2} />
            <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  4 0 0 0 -.76" />
            <feComposite in="print" operator="in" />
          </filter>
        )}
        {daily && !art && (
          <pattern id={id + "dots"} width="320" height="36" patternUnits="userSpaceOnUse" x="616">
            <g fill={stripe} filter={`url(#${id}ink)`}>
              {Array.from({ length: 16 }, (_, i) => (
                <circle key={i} cx={10 + i * 20} cy={i % 2 ? 27 : 9} r={4.6 - i * 0.2} />
              ))}
            </g>
          </pattern>
        )}
        {art && !daily && (
          <linearGradient id={id + "fold"}>
            <stop stopColor={ink} stopOpacity="0" />
            <stop offset=".49" stopColor={ink} stopOpacity=".16" />
            <stop offset=".51" stopColor="white" stopOpacity=".27" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
        )}
      </defs>
      <rect x="-2" y="-600" width="988" height="1800" fill={paper} />
      <rect x="-2" y="-600" width="988" height="1800" fill={"url(#" + id + "wash)"} />
      <rect
        x="-2"
        y="-600"
        width="988"
        height="1800"
        fill={"url(#" + id + "grain)"}
        opacity=".1"
        style={{ mixBlendMode: "multiply" }}
      />
      <ellipse cx={print === 1 ? 96 : 885} cy={print === 0 ? 70 : 535} rx="494" ry="405" fill={`url(#${id}tint)`} />
      {daily && !art && (
        <rect x="736" y="324" width="200" height="180" fill={`url(#${id}dots)`} opacity=".74" />
      )}
      {art && (
        <>
          {artwork ? (
            <image href={artwork} {...artBounds} preserveAspectRatio="xMidYMid slice" />
          ) : variant === 1 ? (
            daily
              ? <image href="/assets/covers/digest/daily-art.svg" x="455" y="90" width="412" height="412" />
              : <image href="/assets/covers/digest/weekly-art.svg" x="182" y="-53" width="771.456" height="771.456" />
          ) : (
            <svg {...artBounds} viewBox="0 0 1000 610" overflow="hidden">
              <Artwork variant={variant} />
            </svg>
          )}
          {daily ? (
            <g transform={`translate(0 ${(print - 1) * 16})`}>
              <path d="M272 411 Q293 506 473 519 T939 344" stroke={ink} strokeWidth="2" strokeLinecap="round" strokeDasharray="2 10" opacity=".54" fill="none" />
              <g fill={stripe}>
                <path d="M0 -34 Q3 -3 28 0 Q3 3 0 34 Q-3 3 -28 0 Q-3 -3 0 -34" transform={artwork ? "translate(286 174)" : "translate(318 174)"} />
                <circle cx="271" cy="210" r="6" />
                <circle cx="412" cy="512" r="7" />
              </g>
              <path fill={ink} d="M0 -24 Q2 -2 19 0 Q2 2 0 24 Q-2 2 -19 0 Q-2 -2 0 -24" transform={artwork ? "translate(912 534)" : "translate(891 440)"} />
            </g>
          ) : (
            <>
              <g fill={`url(#${id}fold)`}>
                <rect x={470 + print * 10} width="36" height="600" />
                <rect transform="translate(984 310) rotate(90)" width="38" height="984" opacity=".65" />
              </g>

              {needsBacking && (
                <>
                  <rect x="38" y="26" width="296" height="84" rx="6" fill={paper} />
                  <rect x="810" y="42" width="140" height="42" rx="5" fill={paper} />
                </>
              )}
              <rect x="48" y="518" width={labelWidth + 192} height="46" fill={paper} />
              <g fontSize="23" fill={ink}>
                <text x="60" y="549" style={{ whiteSpace: "pre" }} textLength={labelWidth} lengthAdjust="spacingAndGlyphs">{label}</text>
                <text x={84 + labelWidth} y="549">{date}</text>
              </g>
            </>
          )}
          <rect
            width="984"
            height="600"
            fill={"url(#" + id + "grain)"}
            opacity=".08"
            style={{ mixBlendMode: "multiply" }}
          />
        </>
      )}
      {archiveLabel ? (
        <image href="/assets/digest/masthead.svg" x="48" y="32" width="276" height="59" />
      ) : kind === "weekly" ? (
        <image href="/assets/covers/digest/weekly-digest.svg" x="48" y="32" width="276" height="72" />
      ) : (
        <image href="/assets/covers/digest/daily-masthead.svg" x="48" y="32" width="228" height="72" />
      )}
      <text className="issue-number" x="935" y="72" textAnchor="end" fontSize="24" fill={ink} opacity=".5">
        {archiveLabel ?? `ISSUE.${number}`}
      </text>
      {daily && (
        <g transform={art ? "translate(48 268)" : "translate(48 155)"} fill={ink} textAnchor="middle">
          {art ? <rect width="178" height="204" fill={paper} /> : (
            <rect x="1.4" y="1.4" width="175.2" height="201.2" fill="none" stroke={stripe} strokeOpacity=".8" strokeWidth="2.8" />
          )}
          <text x="89" y="118" fontSize="128" letterSpacing="-7.68">{start.slice(-2)}</text>
          <text x="89" y="177" fontSize="36" letterSpacing="3.6">{month}</text>
          {art && <text x="0" y="260" textAnchor="start" fontSize="24" opacity=".67">{year}</text>}
        </g>
      )}
      {!art && !daily && (
        <>
          <text
            transform="translate(93 136) rotate(-90)"
            textAnchor="end"
            fontSize="54"
            letterSpacing="0"
            fill={ink}
            opacity=".8"
          >
            {topic}
          </text>
          <g fill={stripe} opacity=".75">
            {Array.from({ length: 30 }, (_, i) => (
              <rect key={i} x="138" y={130 + i * 12.38} width="98" height="2.8" />
            ))}
          </g>
        </>
      )}
      {!art && (
        <>
          <Print daily={daily} photo={artwork ? { image: artwork } : photos[0]} />
          {!daily && <Print photo={photos[artwork ? 0 : 1]} small />}
          {daily ? (
            <g transform="translate(809 183) rotate(-12)" filter={`url(#${id}ink)`}>
              {Array.from({ length: 8 }, (_, i) => (
                <ellipse key={i} transform={`rotate(${i * 45})`} cy="-23" rx="11" ry="21"
                  fill={petal} stroke={paper} strokeWidth="3" paintOrder="stroke" />
              ))}
              <circle r="13" fill={heart} />
            </g>
          ) : (
            <g filter={`url(#${id}ink)`}>
              {variant === 0 ? (
                <image href="/assets/covers/digest/flower.svg" width="112" height="112"
                  transform="translate(827.8 72.8) rotate(121)" />
              ) : (
                <g transform={`translate(${variant % 2 ? 707 : 748} ${92 + variant * 3}) rotate(${variant * 17})`}>
                  {Array.from({ length: petals }, (_, i) => (
                    <ellipse key={i} transform={`rotate(${(360 * i) / petals})`} cy="-29"
                      rx={variant % 2 ? 17 : 11} ry={variant % 3 ? 26 : 31} fill={petal} />
                  ))}
                  <circle r={variant % 2 ? 15 : 20} fill={heart} />
                </g>
              )}
            </g>
          )}
          <rect x="48" y="522.5" width="888" height="1" opacity=".2" />
          <g opacity=".6" fontSize="24" letterSpacing="1">
            <text x="48" y="564" xmlSpace="preserve" style={{ whiteSpace: "pre" }}>
              {daily ? year : label}
            </text>
            {!daily && <text x="936" y="564" textAnchor="end">{date}</text>}
          </g>
        </>
      )}
    </svg>
  );
}
