import { afterEach, describe, expect, it, vi } from "vitest";
import { captureFullPage, shotFailure, shotPlan } from "./fullPageShot";

describe("full page screenshot", () => {
  it("overlaps the last viewport without scrolling past the end", () => {
    expect(shotPlan(800, 600, 900).width).toBe(800);
    expect(shotPlan(800, 600, 900, 2).width).toBe(1600);
    expect(shotPlan(1280, 720, 2600).offsets).toEqual([0, 720, 1440, 1880]);
    expect(shotPlan(1280, 720, 1440).offsets).toEqual([0, 720]);
    expect(shotPlan(1280, 720, 720).offsets).toEqual([0]);
  });

  it("keeps a long page proportional and limits canvas memory", () => {
    const plan = shotPlan(1440, 900, 27000);
    expect(plan.width * plan.height).toBeLessThan(18010000);
    expect(plan.height).toBeLessThanOrEqual(16384);
    expect(plan.width / plan.height).toBeCloseTo(1440 / 27000, 3);
    expect(() => shotPlan(1440, 900, 30000)).toThrow();
  });
});

describe("full-page capture recovery", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    { checks: ["cancelled"], reason: "cancelled", moves: 0, captures: 0 },
    { checks: ["hidden"], reason: "hidden", moves: 0, captures: 0 },
    { checks: [48, 48], reason: "changed", moves: 1, captures: 0 },
    { checks: [48, 0, 48], reason: "changed", moves: 1, captures: 1 },
    { checks: [48, "cancelled"], reason: "cancelled", moves: 1, captures: 0 },
  ])("verifies offsets and restores the page after $checks", async ({ checks, reason, moves, captures }) => {
    vi.useFakeTimers();
    const steps: string[] = [];
    const frame = { url: "https://example.test/", width: 800, viewport: 600, height: 1200, y: 0 };
    const captureVisibleTab = vi.fn(async () => "unused");
    vi.stubGlobal("OffscreenCanvas", class { getContext() { return {}; } });
    vi.stubGlobal("navigator", { locks: {
      request: (_key: string, _options: unknown, run: (lock: object) => unknown) => run({}),
    } });
    vi.stubGlobal("browser", {
      tabs: { query: async () => [{ id: 1 }], captureVisibleTab },
      scripting: {
        executeScript: async ({ args }: { args?: string[] }) => {
          if (!args) return [{ result: "" }];
          steps.push(args[0]!);
          const check = args[0] === "check" ? checks.shift() : 0;
          return [{ result: typeof check === "string" ? check : { ...frame, y: check } }];
        },
      },
    });
    const tab = { id: 1, windowId: 2, url: frame.url } as Browser.tabs.Tab;
    const result = captureFullPage(tab, "document").catch(shotFailure);
    await vi.runAllTimersAsync();
    expect(await result).toBe(reason);
    expect(steps.filter(step => step === "adjust")).toHaveLength(moves);
    expect(captureVisibleTab).toHaveBeenCalledTimes(captures);
    expect(steps.at(-1)).toBe("restore");
  });

  it("distinguishes missing access, length limits and unknown failures", () => {
    expect(shotFailure(new Error("Either the '<all_urls>' or 'activeTab' permission is required."))).toBe("permission");
    expect(shotFailure(new Error("Storage error"))).toBe("failed");
    expect(shotPlan(800, 600, 600 * 32).offsets).toHaveLength(32);
    expect(() => shotPlan(800, 600, 600 * 32 + 1)).toThrow("too-long");
  });

  it.each([
    { initial: 1200, final: 1300, shift: 0, expected: 1300 },
    { initial: 1200, final: 1160, shift: 0, expected: 1160 },
    { initial: 1200, final: 1200, shift: -36, expected: 1236 },
  ])("stitches dynamic strips to $expected pixels", async ({ initial, final, shift, expected }) => {
    vi.useFakeTimers();
    let y = 0;
    let pending = true;
    const drawImage = vi.fn();
    const close = vi.fn();
    const frame = { width: 800, height: 600, close };
    vi.stubGlobal("OffscreenCanvas", class {
      constructor(public width: number, public height: number) {}
      getContext() { return { drawImage }; }
      transferToImageBitmap() { return { width: this.width, height: this.height, close }; }
      convertToBlob() { return Promise.resolve(new Blob()); }
    });
    vi.stubGlobal("navigator", { locks: {
      request: (_key: string, _options: unknown, run: (lock: object) => unknown) => run({}),
    } });
    vi.stubGlobal("fetch", async () => ({ blob: async () => new Blob() }));
    vi.stubGlobal("createImageBitmap", async () => frame);
    const tab = { id: 1, windowId: 2, url: "https://example.test/" } as Browser.tabs.Tab;
    vi.stubGlobal("browser", {
      tabs: { query: async () => [tab], captureVisibleTab: async () => "frame" },
      scripting: {
        executeScript: async ({ args }: { args?: [string, number] }) => {
          if (!args) return [{ result: "" }];
          if (args[0] === "move" || args[0] === "adjust") y = Math.min(args[1], final - 600);
          const result = { url: tab.url, width: 800, viewport: 600, windowWidth: 800, windowHeight: 600,
            left: 0, top: 0, height: y ? final : initial, y, pending, shift: y === 528 ? shift : 0 };
          if (args[0] === "check") pending = false;
          return [{ result }];
        },
      },
    });
    const capture = captureFullPage(tab, "document");
    await vi.runAllTimersAsync();
    expect((await capture).height).toBe(expected);
    const strips = drawImage.mock.calls.filter(call => call[0] === frame);
    expect(strips[1]![2]).toBe(72 + shift);
    expect(strips.at(-1)![6] + strips.at(-1)![8]).toBe(expected);
  });
});
