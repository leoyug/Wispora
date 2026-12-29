import { useRef } from "react";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import type { CoverData } from "@/src/domain/inspiration";
import { t } from "@/src/i18n/ui";

export type CoverChoice = NonNullable<CoverData["source"]>;
const labels = { upload: "上传图片", default: "默认", og: "页面 OG 图", screenshot: "网站截图", refresh: "重新生成" };

export function DetailCoverMenu({ cover, preferred, busy, choose, upload }: {
  cover: CoverData;
  preferred: "og" | "screenshot";
  busy: boolean;
  choose: (choice: Exclude<CoverChoice, "upload">, refresh: boolean) => void;
  upload: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const source = cover.source ?? (cover.blob || cover.fileId ? "upload" : "default");
  const current = busy ? t("处理中") : source === "upload" ? t("已上传图片") : t(labels[source]);
  return <>
    <SelectMenu<keyof typeof labels> label={t("封面")} value={source} triggerLabel={current} isDisabled={busy}
      options={(["upload", "default", "og", "screenshot", "refresh"] as const).map(value => ({
        value, label: t(labels[value]), hint: value === "default" ? t(labels[preferred]) : undefined,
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
