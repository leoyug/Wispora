import { describe, expect, it } from "vitest";
import { clampScale, imageOffset, coverTransform, trackpadSwipe } from "./detailGeometry";

describe("detail image gestures", () => {
  it("keeps fit as the minimum and limits magnification to six", () => {
    expect([0.5, 1, 2.5, 9].map(clampScale)).toEqual([1, 1, 2.5, 6]);
  });

  it("centers the short axis and bounds both sides of a zoomed image", () => {
    expect(imageOffset(30, 100, 260, 2)).toBe(0);
    expect(imageOffset(-900, 500, 600, 2)).toBe(-200);
    expect(imageOffset(900, 500, 600, 2)).toBe(200);
    expect(imageOffset(80, 500, 600, 2)).toBe(80);
  });
});

it("matches the card crop with uniform scaling in either aspect ratio", () => {
  for (const preview of [
    { width: 1200, height: 400 },
    { width: 420, height: 900 },
  ]) {
    const { scale, insetX, insetY } = coverTransform({ width: 320, height: 180 }, preview);
    expect((preview.width - 2 * insetX) * scale).toBeCloseTo(320);
    expect((preview.height - 2 * insetY) * scale).toBeCloseTo(180);
    expect(Math.min(insetX, insetY)).toBe(0);
  }
});
it("accepts one deliberate horizontal stroke and ignores trailing inertia and vertical scroll", () => {
  const swipe = trackpadSwipe();
  expect([0, 20, 40, 60, 80].map((t) => swipe(48, 3, t))).toEqual([0, 1, 0, 0, 0]);
  expect(swipe(-110, 4, 380)).toBe(-1);
  expect(swipe(12, 70, 650)).toBe(0);
  expect(swipe(100, 8, 670)).toBe(0);
});
