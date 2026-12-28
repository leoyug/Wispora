import { describe, expect, it } from "vitest";
import { getArticleCardExcerpt } from "./getInspirationPresentation";

describe("article card excerpt", () => {
  const canonicalUrl = "https://x.com/example/status/123";
  it.each(["帖子对话", "文章 对话 ", "PostConversation", "Article Conversation "])("omits X heading %s", prefix => {
    expect(getArticleCardExcerpt({ canonicalUrl, snapshotText: prefix + "正文" })).toBe("正文");
  });
  it("preserves other sites and labels inside the post", () => {
    const snapshotText = "文章对话正文";
    expect(getArticleCardExcerpt({ canonicalUrl: "https://example.org/", snapshotText })).toBe(snapshotText);
    expect(getArticleCardExcerpt({ canonicalUrl, snapshotText: "关于" + snapshotText })).toBe("关于" + snapshotText);
  });
});
