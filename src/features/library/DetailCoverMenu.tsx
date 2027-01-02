import { websiteSource } from "@/src/domain/websiteCover";
import { useRef } from "react";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import type { CoverData } from "@/src/domain/inspiration";
import { t, tf } from "@/src/i18n/ui";

export type CoverChoice = NonNullable<CoverData["source"]>;
const labels = { upload: "上传图片", default: "默认", og: "页面 OG 图", screenshot: "网站截图", refresh: "重新生成" };

export function DetailCoverMenu({ cover, website, shot, preferred, busy, choose, upload }: {
  cover: CoverData;
  website: boolean;
  shot?: { width: number; height: number };
  preferred: "og" | "screenshot";
  busy: boolean;
  choose: (choice: Exclude<CoverChoice, "upload">, refresh: boolean) => void;
  upload: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const source = website ? websiteSource(cover) : cover.source ?? (cover.blob || cover.fileId ? "upload" : "default");
  const hasShot = shot || ((cover.source === "screenshot" || cover.source === "default") && (cover.fileId || cover.blob));
  const actual = preferred === "screenshot"
    ? hasShot ? t("截图") : t("自动封面")
    : cover.ogImage || cover.image ? t("页面 OG 图") : t("自动封面");
  const current = busy ? t("处理中") : source === "upload" ? t("已上传图片")
    : website && source === "default" ? tf("默认 · {source}", { source: actual }) : t(labels[source]);
  return <>
    <SelectMenu<keyof typeof labels> label={t("素材")} value={source} triggerLabel={current} isDisabled={busy}
      options={(["upload", "default", "og", "screenshot", "refresh"] as const).map(value => ({
        value, label: t(labels[value]), hint: value === "default" ? t(labels[preferred])
          : value === "screenshot" && shot ? [shot.width, shot.height].join(" × ") : undefined,
        separatorBefore: value === "refresh",
      }))}
      onChange={key => {
        const next = key === "refresh" ? source : key;
        if (next === "upload") input.current?.click();
        else choose(next, key === "refresh");
      }}
    />
    <input hidden type="file" accept="image/*" ref={input} onChange={e => {
      const file = e.currentTarget.files?.[0];
      e.currentTarget.value = "";
      if (file) upload(file);
    }} />
  </>;
}
