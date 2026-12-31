import { describe, expect, it } from "vitest";
import { browseSnapshot, defaults, normalizeGeneral, startupParams } from "./generalPreferences";

const resume = { ...defaults, start: "last", remember: true } as const;
const saved = "collection=c&layout=list&sort=oldest&q=hello&tagId=a&tagId=b";
describe("general preferences", () => {
  it("keeps existing behavior without opt-in and ignores corrupt values", () => {
    expect(normalizeGeneral({ layout: "constructor", start: 1, remember: "true" })).toEqual(defaults);
    expect(startupParams("", defaults, saved).toString()).toBe("layout=cards&sort=newest");
  });
  it("keeps website card and detail preferences independent across upgrades", () => {
    expect(normalizeGeneral({ coverSource: "og" }).detailPreview).toBe("screenshot");
    expect(normalizeGeneral({ detailPreview: "cover", coverSource: "screenshot" }))
      .toMatchObject({ detailPreview: "cover", coverSource: "screenshot" });
    expect(normalizeGeneral({ detailPreview: "invalid" }).detailPreview).toBe("screenshot");
  });
  it("keeps reading preferences independent and resets unknown values", () => {
    expect(normalizeGeneral({ readerFont: "serif", readerSize: "largest" }))
      .toMatchObject({ readerFont: "system", readerSize: "largest" });
    expect(normalizeGeneral({ readerFont: "unknown", readerSize: -1 }))
      .toMatchObject({ readerFont: "system", readerSize: "normal" });
  });
  it("resumes a collection and repeated tag filters without reopening a dialog", () => {
    const params = startupParams("", resume, saved + "&item=private");
    expect(params.get("collection")).toBe("c");
    expect(params.getAll("tagId")).toEqual(["a", "b"]);
    expect(params.has("item")).toBe(false);
  });
  it("prioritizes explicit links over saved filters and defaults", () => {
    const params = startupParams("?scope=all&sort=newest&q=new", resume, saved);
    expect(Object.fromEntries(params)).toEqual({ scope: "all", sort: "newest", q: "new", layout: "list" });
    expect(startupParams("?item=a", resume, saved).has("collection")).toBe(false);
    expect(startupParams("?layout=cards", resume, saved).get("layout")).toBe("cards");
  });
  it("separates startup location from presentation and filters", () => {
    const params = startupParams("", { ...resume, start: "read-later" }, saved);
    expect(Object.fromEntries(params)).toEqual({ view: "read-later", layout: "list", sort: "oldest" });
    expect(startupParams("", { ...defaults, start: "unprocessed", sort: "oldest" }, saved).get("scope")).toBe("unprocessed");
  });
  it("restores filters at the default location even when the URL spelled out all", () => {
    const prefs = { ...defaults, remember: true };
    const prior = browseSnapshot(new URLSearchParams("scope=all&q=design&tagId=a"), prefs);
    expect(startupParams("", prefs, prior).get("q")).toBe("design");
    expect(startupParams("?scope=all", prefs, prior).has("q")).toBe(false);
  });
  it("stores only opted-in state and never persists item or seed parameters", () => {
    const params = new URLSearchParams(saved + "&item=x&seed=demo");
    expect(browseSnapshot(params, defaults)).toBe("");
    expect(browseSnapshot(params, { ...resume, remember: false })).toBe("collection=c");
    expect(browseSnapshot(params, resume)).not.toMatch(/item|seed/);
  });
});

it("migrates compact card defaults and remembered layouts to list", () => {
  expect(normalizeGeneral({layout:"compact"}).layout).toBe("list");
  expect(startupParams("",resume,"layout=compact").get("layout")).toBe("list");
});

it("restores workbench facets and update order only when enabled", () => {
  const params = new URLSearchParams("kind=article&kind=website&folder=x&domain=example.com&sort=updated");
  const restored = startupParams("", resume, browseSnapshot(params, resume));
  expect(restored.getAll("kind")).toEqual(["article","website"]);
  expect(restored.get("domain")).toBe("example.com");
  expect(restored.get("folder")).toBe("x");
  expect(restored.get("sort")).toBe("updated");
  expect(browseSnapshot(params, defaults)).toBe("");
});

describe("appearance preferences", () => {
  it("keeps legacy settings and rejects unknown appearance options independently", () => {
    expect(normalizeGeneral({ sort: "oldest", interfaceDensity: "constructor", cardRadius: 2,
      coverRatio: "classic", motion: "reduce" })).toEqual({
      ...defaults, sort: "oldest", coverRatio: "classic", motion: "reduce",
    });
  });

  it("round trips each appearance setting through local storage serialization", () => {
    const prefs = { ...defaults, interfaceDensity: "relaxed", cardRadius: "large", coverRatio: "original", motion: "reduce" };
    expect(normalizeGeneral(JSON.parse(JSON.stringify(prefs)))).toEqual(prefs);
  });
});

describe("reader migration", () => {
  it.each(["normal","large","larger","largest"])("preserves %s until a preset is selected",readerSize=>{
    const prefs=normalizeGeneral({readerFont:"serif",readerSize,reading:{zh:{preset:"Medium",resetSize:true},en:{preset:"obsolete"}}});
    expect(prefs.readerSize).toBe(readerSize);
    expect(prefs.reading.zh).toEqual({font:"auto",preset:"Medium",resetSize:true});
    expect(prefs.reading.en).toEqual({font:"auto",preset:"系统",resetSize:false});
  });
});
