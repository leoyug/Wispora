import { afterEach, expect, it, vi } from "vitest";
import { watchAiRevocations } from "./config";
import { digestScheduleKey } from "@/src/features/digest/digestPreferences";
import { defaultDigestOptions } from "@/src/domain/digestOptions";

afterEach(() => vi.unstubAllGlobals());

it("updates open settings only when their own saved authorization is lost", () => {
  const addListener = vi.fn();
  const removeListener = vi.fn();
  vi.stubGlobal("browser", { storage: { onChanged: { addListener, removeListener } } });
  const notify = vi.fn();
  const stop = watchAiRevocations(notify);
  const change = addListener.mock.calls[0]![0];
  const schedule = {
    frequency: "weekly",
    authorization: "test-service",
    options: { ...defaultDigestOptions, ai: true },
  };
  const revoke = {
    "wanderland.ai.settings": { oldValue: { enabled: true }, newValue: { enabled: false } },
    [digestScheduleKey]: { oldValue: schedule, newValue: { frequency: "weekly" } },
  };
  change(revoke, "session");
  change({ [digestScheduleKey]: { oldValue: schedule, newValue: { ...schedule, frequency: "daily" } } }, "local");
  expect(notify).not.toHaveBeenCalled();
  change({ [digestScheduleKey]: revoke[digestScheduleKey] }, "local");
  expect(notify.mock.calls).toEqual([["digest"]]);
  change({ "wanderland.ai.settings": revoke["wanderland.ai.settings"] }, "local");
  expect(notify.mock.calls).toEqual([["digest"], ["organization"]]);
  stop?.();
  expect(removeListener).toHaveBeenCalledWith(change);
});
