import { expect, it } from "vitest";
import { sourceDomain } from "./sourceDomain";

it.each([
  ["https://news.blog.example.co.uk/story?q=1#more", "news.blog.example.co.uk"],
  ["https://ui.shadcn.com/docs/components", "ui.shadcn.com"],
  ["https://demo.github.io/posts", "demo.github.io"],
  ["https://www.example.com/path", "example.com"],
  ["http://localhost:3000/test", "localhost"],
  ["http://127.0.0.1:8000/path", "127.0.0.1"],
  ["invalid", "fallback"],
])("displays the source domain of %s", (url, expected) => {
  expect(sourceDomain(url, "fallback")).toBe(expected);
});
