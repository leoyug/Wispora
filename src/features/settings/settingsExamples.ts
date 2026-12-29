import type { LibraryItem, SavedItemKind } from "@/src/domain/inspiration";
import { t } from "@/src/i18n/ui";

// Packaged assets only. Examples never read the library or request a provider.
export function settingsExamples(): LibraryItem[] {
  const samples: [SavedItemKind, string, string, string, string, string][] = [
    [
      "website",
      "Paper",
      "paper.design",
      "paper",
      t("界面设计"),
      t("在画布上设计网页，调整字体、间距和颜色，比较不同的版式。"),
    ],
    [
      "website",
      "Spline",
      "spline.design",
      "spline",
      t("三维设计"),
      t("在浏览器中搭建三维场景，为模型添加材质、光照和交互。"),
    ],
    [
      "article",
      t("让页面更易阅读"),
      "example.com/reading",
      "paper",
      t("网页排版"),
      t("通过调整字号、行距和每行字数，改善长文阅读体验。"),
    ],
    [
      "follow",
      t("设计工具周刊"),
      "example.com/tools",
      "spline",
      t("设计工具"),
      t("每周介绍新的设计工具，分享实际项目中的用法。"),
    ],
  ];
  return samples.map(([kind, title, path, image, tag, description], i) => {
    const url = "https://" + path;
    const time = new Date(2026, 11, 18, 12, i).getTime();
    const host = new URL(url).hostname;
    return {
      id: "sample-" + i,
      kind,
      title,
      description,
      url,
      originalUrl: url,
      canonicalUrl: url,
      siteHost: host,
      sourceLabel: host,
      tags: [tag],
      tagIds: [],
      isFavorite: false,
      aiStatus: "complete",
      snapshotStatus: "pending",
      snapshotText: "",
      savedAt: "",
      createdAt: time,
      updatedAt: time,
      cover: {
        image: "/assets/covers/digest/" + image + ".jpg",
        label: title,
        background: "var(--color-background-surface)",
        foreground: "var(--color-content-primary)",
        motif: "type",
      },
    };
  });
}
