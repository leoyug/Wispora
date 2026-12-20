import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DigestCollage } from "./DigestCollage";

function cover(kind: "daily" | "weekly", art: boolean, artwork?: string) {
  return renderToStaticMarkup(
    <DigestCollage
      kind={kind}
      art={art}
      artwork={artwork}
      number={art ? 28 : 29}
      topic="DRAW"
      photos={[{ image: "paper.jpg" }, { image: "spline.jpg" }]}
      periodStart={new Date(2026, 11, 28).getTime()}
      periodEnd={new Date(2026, 11, kind === "daily" ? 29 : 35).getTime()}
    />,
  );
}

describe("digest cover layouts", () => {
  it("prints the weekly range through the last included local date", () => {
    const week = cover("weekly", false);
    expect(week).toContain("12.28 — 01.03");
    expect(week).toContain("2026 / 2027");
    expect(week).toContain("paper.jpg");
    expect(week).toContain("spline.jpg");
    expect(week).toContain("flower.svg");
    expect(week).toContain("feDisplacementMap");
  });

  it("uses one photo with the daily date stamp and no repeated date", () => {
    const day = cover("daily", false);
    expect(day).toContain("paper.jpg");
    expect(day).not.toContain("spline.jpg");
    expect(day).toContain('dots"');
    expect(day.match(/<ellipse[^>]*cy="-23"/g)).toHaveLength(8);
    expect(day).toContain("feDisplacementMap");
    expect(day).toContain(">28</text>");
    expect(day).toContain(">DEC</text>");
    expect(day).not.toContain("12.28");
    expect(day).not.toContain("DRAW");
  });

  it("uses the appropriate print for each art edition", () => {
    expect(cover("weekly", true)).toContain("weekly-art.svg");
    const day = cover("daily", true);
    expect(day).toContain("daily-art.svg");
    expect(day).toContain(">2026</text>");
    expect(day).not.toContain("paper.jpg");
  });

  it("keeps the saved illustration and the daily date stamp", () => {
    const day = cover("daily", true, "saved.jpg");
    expect(day).toContain("saved.jpg");
    expect(day).not.toContain("daily-art.svg");
    expect(day).toContain(">DEC</text>");
  });
});
