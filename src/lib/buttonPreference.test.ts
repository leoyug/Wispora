import { afterEach, expect, it, vi } from "vitest";
import { applyButtonStyle, BUTTON_STYLE_KEY, getButtonStyle, initializeButtonStyle, initializeInstalledButtonStyle, setButtonStyle } from "./buttonPreference";

afterEach(() => {
  vi.unstubAllGlobals();
  applyButtonStyle("flat");
});

function storage() {
  const values: Record<string, unknown> = {};
  const local = { get: async () => values, set: async (changes: object) => { Object.assign(values, changes); } };
  const addListener = vi.fn();
  vi.stubGlobal("browser", { runtime: { id: "demo" }, storage: { local, onChanged: { addListener } } });
  return { values, addListener };
}

it("starts raised on install and respects an explicit flat selection", async () => {
  const { values } = storage();
  await initializeInstalledButtonStyle("install");
  await initializeButtonStyle();
  expect(getButtonStyle()).toBe("raised");
  await setButtonStyle("flat");
  await initializeInstalledButtonStyle("update");
  await initializeInstalledButtonStyle("install");
  expect(values[BUTTON_STYLE_KEY]).toBe("flat");
});

it("keeps legacy installs flat and follows local changes across views", async () => {
  const { values, addListener } = storage();
  await initializeInstalledButtonStyle("update");
  await initializeButtonStyle();
  expect(values).toEqual({});
  expect(getButtonStyle()).toBe("flat");
  const listener = addListener.mock.calls[0]![0];
  listener({ [BUTTON_STYLE_KEY]: { newValue: "raised" } }, "local");
  expect(getButtonStyle()).toBe("raised");
  listener({ [BUTTON_STYLE_KEY]: { newValue: "flat" } }, "sync");
  expect(getButtonStyle()).toBe("raised");
  listener({ [BUTTON_STYLE_KEY]: {} }, "local");
  expect(getButtonStyle()).toBe("flat");
});
