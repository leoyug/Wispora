import { describe, expect, it } from "vitest";
import { enUS } from "@/src/i18n/messages.en";
import { displayUpdateVersion, toManifestVersion, productVersion } from "@/src/lib/extensionVersion";
import { releases, visibleReleases } from "./releases";

describe("release notes", () => {
  it("keeps the installed release first and older entries in descending order", () => {
    expect(releases[0].version).toBe(productVersion);
    const compare = new Intl.Collator("en", { numeric: true });
    for (const [index, release] of releases.entries()) {
      const previous = releases[index - 1];
      if (previous) {
        expect(compare.compare(previous.version, release.version)).toBeGreaterThan(0);
        expect(previous.date >= release.date).toBe(true);
      }
      expect(release.changes.length).toBeGreaterThan(0);
      for (const change of release.changes) {
        expect(enUS[change.title]).toBeTruthy();
        expect(enUS[change.text]).toBeTruthy();
      }
    }
  });

  it("keeps the upgrade number above legacy builds and shows the product version", () => {
    const manifestVersion = toManifestVersion(productVersion);
    expect(manifestVersion).toBe(`1.${productVersion}`);
    expect(displayUpdateVersion(manifestVersion)).toBe(productVersion);
    expect(displayUpdateVersion("1.0.10.0")).toBe("0.10.0");
    expect(displayUpdateVersion("1.0.0")).toBe("1.0.0");
    expect(displayUpdateVersion(undefined)).toBeUndefined();
  });
});

it("shows releases through 0.5.0 and keeps earlier entries archived", () => {
  expect(visibleReleases[0]).toBe(releases[0]);
  expect(visibleReleases.at(-1)?.version).toBe("0.5.0");
  expect(releases.some(entry => entry.version === "0.4.3")).toBe(true);
});
