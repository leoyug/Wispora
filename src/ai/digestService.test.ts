import { digestPrompts } from "@/src/domain/digestPrompts";
import { localOnlyDigest } from "@/src/domain/digestEdition";
import "fake-indexeddb/auto";
import { buildDigest } from "@/src/domain/digest";
import { db } from "@/src/db/database";
import { digestRepository } from "@/src/db/digestRepository";
import { runDigestCycle, digestAlarm } from "./digestRunner";
import { afterEach, expect, it, vi } from "vitest";
import { defaultDigestOptions } from "@/src/domain/digestOptions";
import {
  digestScheduleKey,
  normalizeDigestSchedule,
  type DigestSchedule,
} from "@/src/features/digest/digestPreferences";
import type { LibraryItem } from "@/src/domain/inspiration";
import { digestTarget, digestConfirmation } from "./digestAccess";
import { generateDigest, previewDigest } from "./digestService";
import { defaultPreferences } from "./preferences";
import { defaultAiSettings, saveAiSettings, getAiCredentials } from "./config";

afterEach(() => vi.unstubAllGlobals());

function item(title: string, patch: Partial<LibraryItem> = {}): LibraryItem {
  const url = "https://good.example/" + title;
  return {
    id: title,
    kind: "website",
    title,
    url,
    originalUrl: url,
    canonicalUrl: url,
    siteHost: "good.example",
    tags: ["design"],
    description: "PRIVATE EXCERPT",
    snapshotText: "PRIVATE TEXT",
    cover: { image: "PRIVATE IMAGE" },
    createdAt: new Date(2026, 11, 17).getTime(),
    ...patch,
  } as LibraryItem;
}
async function setup() {
  const settings = {
    ...defaultAiSettings,
    enabled: false,
    model: "sample",
    preferences: { ...defaultPreferences, body: false, excluded: "blocked.example", kinds: [] },
  };
  const schedule: DigestSchedule = {
    frequency: "daily",
    authorization: digestTarget(settings),
    options: { ...defaultDigestOptions, ai: true, kinds: ["website"], focus: "design" },
  };
  const values: Record<string, unknown> = { [digestScheduleKey]: schedule };
  const area = { get: async () => values, set: async (v: object) => Object.assign(values, v), remove: async () => {} };
  const contains = vi.fn(async () => true);
  vi.stubGlobal("browser", {
    runtime: { id: "test" },
    permissions: { contains },
    storage: { local: area, session: area },
  });
  await saveAiSettings({ ...settings, apiKey: "test-key", apiKeyStorage: "local" });
  const send = vi.fn(async (_url: string, init: RequestInit) => {
    const data = JSON.parse(JSON.parse(String(init.body)).messages[1].content);
    const content = JSON.stringify({
      title: "Design",
      introduction: "intro",
      closing: null,
      groups: [
        {
          title: "Group",
          summary: null,
          items: data.current.map(({ source }: { source: string }) => ({
            source,
            level: "title",
            comment: null,
            related: null,
          })),
        },
      ],
    });
    return Response.json({ choices: [{ message: { content } }] });
  });
  vi.stubGlobal("fetch", send);
  const confirmation = digestConfirmation(schedule);
  const run = (rows: LibraryItem[] = [item("visible")]) => previewDigest(confirmation, async () => rows);
  return { settings, values, schedule, contains, send, run };
}

it("uses the saved service with single-item processing disabled and sends only permitted metadata", async () => {
  const { run, send } = await setup();
  expect(await getAiCredentials()).toBeNull();
  expect(
    await run([
      item("visible"),
      item("duplicate", { createdAt: new Date(2026, 11, 17, 1).getTime(), canonicalUrl: item("visible").canonicalUrl }),
      item("redirect", { originalUrl: "https://sub.blocked.example/x" }),
      item("blocked", { canonicalUrl: "https://blocked.example/" }),
      item("archived", { archivedAt: 1 }),
      item("article", { kind: "article" }),
      item("old", { createdAt: 1 }),
    ]),
  ).toMatchObject({ introduction: "intro" });
  const [url, init] = send.mock.calls[0]!;
  expect(url).toContain("/chat/completions");
  expect(init).toMatchObject({ redirect: "error", credentials: "omit", headers: { Authorization: "Bearer test-key" } });
  const payload = JSON.parse(String(init.body));
  expect(JSON.parse(payload.messages[1].content)).toEqual({
    current: [{ source: "C1", title: "visible", tags: ["design"] }],
    past: [{ forSource: "C1", source: "P1", title: "old", tags: ["design"] }],
    focus: "design",
    language: expect.any(String),
  });
  expect(String(init.body)).not.toMatch(/PRIVATE|https:|test-key/);
});
it("requires fresh digest authorization after browser revocation even with temporary host access", async () => {
  const { run, send, contains, values, schedule } = await setup();
  const { reconcileRemovedAccess } = await import("./hostPermissions");
  const origins = ["https://api.openai.com/*"];
  await run();
  expect(send).toHaveBeenCalledTimes(1);
  await reconcileRemovedAccess(["https://unrelated.example/*"]);
  expect(values[digestScheduleKey]).toEqual(schedule);
  expect(await contains()).toBe(true);
  await reconcileRemovedAccess(origins);
  expect(await run()).toBeNull();
  expect(send).toHaveBeenCalledTimes(1);
  values[digestScheduleKey] = schedule;
  await run();
  expect(send).toHaveBeenCalledTimes(2);
  expect(await getAiCredentials()).toBeNull();
});

it("rejects legacy flags, stale confirmations, removed host permissions and changed services", async () => {
  const { schedule, run, send, contains, values, settings } = await setup();
  expect(normalizeDigestSchedule({ ...schedule, authorization: undefined }).options?.ai).toBe(false);
  contains.mockResolvedValueOnce(false);
  expect(await run()).toBeNull();
  schedule.options!.includePast = false;
  expect(await run()).toBeNull();
  schedule.options!.includePast = true;
  schedule.options!.ai = false;
  expect(await run()).toBeNull();
  schedule.options!.ai = true;
  values["wanderland.ai.settings"] = { ...settings, model: "changed" };
  expect(await run()).toBeNull();
  expect(send).not.toHaveBeenCalled();
});
it("rechecks exclusions, caps the current period and omits history when disabled", async () => {
  const { schedule, send, values, settings } = await setup();
  schedule.options!.includePast = false;
  const run = () =>
    previewDigest(digestConfirmation(schedule), async () => [
      ...Array.from({ length: 25 }, (_, i) => item(String(i))),
      item("old", { createdAt: 1 }),
    ]);
  expect(await run()).toMatchObject({ introduction: "intro" });
  const data = JSON.parse(JSON.parse(String(send.mock.calls[0]![1].body)).messages[1].content);
  expect(data.current).toHaveLength(20);
  expect(data.past).toEqual([]);
  values["wanderland.ai.settings"] = {
    ...settings,
    preferences: { ...settings.preferences, excluded: "good.example" },
  };
  expect(await run()).toBeNull();
  expect(send).toHaveBeenCalledTimes(1);
});

it("does not fall back to sending an older period when the current one is excluded", async () => {
  const { run, send } = await setup();
  expect(
    await run([item("blocked", { originalUrl: "https://blocked.example/" }), item("older", { createdAt: 1 })]),
  ).toBeNull();
  expect(send).not.toHaveBeenCalled();
});

it("discards a valid response when access changes during generation", async () => {
  const { schedule, run, send } = await setup();
  const respond = send.getMockImplementation()!;
  send.mockImplementationOnce(async (url, init) => {
    schedule.options!.ai = false;
    return respond(url, init);
  });
  expect(await run()).toBeNull();
  expect(send).toHaveBeenCalledTimes(1);
});

it("rejects unstructured prose and stale writing preferences without retrying", async () => {
  const { run, send, schedule } = await setup();
  send.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: "plain text" } }] }));
  expect(await run()).toBeNull();
  schedule.options!.voice = "editor";
  expect(await run()).toBeNull();
  expect(send).toHaveBeenCalledTimes(1);
});

it("prioritizes focus before applying the preview limit and rejects truncated results", async () => {
  const { schedule, send } = await setup();
  schedule.options!.focus = "grid";
  const rows = Array.from({ length: 22 }, (_, i) => item(String(i)));
  rows.push(item("Zero", { tags: ["Grid"] }));
  const run = () => previewDigest(digestConfirmation(schedule), async () => rows);
  expect((await run())?.entries[0]).toBe("Zero");
  const complete = send.getMockImplementation()!;
  send.mockImplementationOnce(async (url, init) => {
    const body = await (await complete(url, init)).json();
    body.choices[0].finish_reason = "length";
    return Response.json(body);
  });
  expect(await run()).toBeNull();
});

it("sends only relevant, authorized history paired with the right temporary source", async () => {
  const { run, send } = await setup();
  await run([
    item("Layout", { tags: ["Grid"] }),
    item("Typography", { tags: ["Fonts"] }),
    item("Old print", { tags: ["fonts"], createdAt: 1 }),
    item("Blocked", { originalUrl: "https://blocked.example/", tags: ["Grid"], createdAt: 2 }),
    item("Weather", { tags: ["Rain"], isFavorite: true, createdAt: 3 }),
  ]);
  const data = JSON.parse(JSON.parse(String(send.mock.calls[0]![1].body)).messages[1].content);
  expect(data.past).toEqual([{ source: "P1", forSource: "C2", title: "Old print", tags: ["fonts"] }]);
});

it("publishes once after consent, recovers an interrupted lease and retries only on request", async () => {
  const { schedule, send } = await setup();
  const alarms = { create: vi.fn(), clear: vi.fn() };
  Object.assign(browser, { alarms });
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - 2);
  const grant = date.getTime();
  schedule.automaticSince = grant;
  schedule.options!.automatic = true;
  const rows = [
    item("older", { createdAt: grant - 86400000 }),
    item("visible", { createdAt: grant }),
    item("hidden", { createdAt: grant, canonicalUrl: "https://blocked.example/private" }),
  ];
  try {
    for (const row of rows) await db.savedItems.put({ ...row, tagIds: [], updatedAt: grant });
    send.mockRejectedValueOnce(new Error("offline"));
    await runDigestCycle();
    expect(alarms.create).toHaveBeenLastCalledWith(digestAlarm, { when: expect.any(Number) });
    const [job] = await digestRepository.jobs();
    expect(job).toMatchObject({ status: "failed", grant });
    const id = job!.id;
    expect(await digestRepository.list()).toHaveLength(2);
    expect((await digestRepository.get(id))?.editorial).toBeUndefined();
    await runDigestCycle();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![1].body).not.toContain("hidden");
    await digestRepository.retry(id);
    await digestRepository.claim(id, grant);
    db.close();
    await db.open();
    await runDigestCycle();
    expect(send).toHaveBeenCalledTimes(1);
    await db.digestJobs.put({ id, grant, status: "running", expiresAt: 1, token: "interrupted" });
    send.mockRejectedValueOnce(new Error("offline"));
    await runDigestCycle();
    expect(send).toHaveBeenCalledTimes(2);
    await runDigestCycle(id);
    await runDigestCycle(id);
    expect(send).toHaveBeenCalledTimes(3);
    expect(await digestRepository.jobs()).toEqual([]);
    expect((await digestRepository.get(id))?.editorial?.groups.flatMap((g) => g.items.map((i) => i.entryId))).toEqual([
      "visible",
      "hidden",
    ]);
    expect(await digestRepository.list()).toHaveLength(2);
    await db.digestJobs.put({ id: "stale", grant, status: "pending" });
    schedule.frequency = "off";
    await runDigestCycle();
    expect(alarms.clear).toHaveBeenCalledWith(digestAlarm);
    expect(await digestRepository.jobs()).toEqual([]);
  } finally {
    await db.delete();
  }
});

it("requires an active automatic grant for the same period and rejects revocation during generation", async () => {
  const { schedule, send } = await setup();
  const grant = new Date(2024, 1, 1, 12).getTime();
  const row = item("visible", { createdAt: grant });
  const edition = buildDigest("daily", grant, [row]);
  const run = () => generateDigest(digestConfirmation(schedule), async () => [row], { edition, grant });
  expect(await run()).toBeNull();
  schedule.options!.automatic = true;
  schedule.automaticSince = grant + 1;
  expect(await run()).toBeNull();
  schedule.automaticSince = grant;
  row.title = "Edited after publication";
  expect(await run()).toBe(localOnlyDigest);
  expect(send).not.toHaveBeenCalled();
  row.title = "visible";
  const respond = send.getMockImplementation()!;
  send.mockImplementationOnce(async (url, init) => {
    delete schedule.automaticSince;
    return respond(url, init);
  });
  expect(await run()).toBeNull();
  expect(send).toHaveBeenCalledTimes(1);
});

async function mediaSetup(model = "gpt-4.1-mini", body = true) {
  const { schedule, settings, send } = await setup();
  const service = { ...settings, model, preferences: { ...settings.preferences, body } };
  await saveAiSettings({ ...service, apiKey: "test-key", apiKeyStorage: "local" });
  schedule.authorization = digestTarget(service);
  schedule.options!.vision = true;
  schedule.options!.generation = "ai";
  schedule.visionGrant = schedule.authorization;
  schedule.imageGrant = JSON.stringify([schedule.authorization, schedule.options!.imageModel]);
  const row = item("Private website");
  row.cover = { ...row.cover, isUserSelected: true, blob: new Blob(["raw screenshot"], { type: "image/png" }) };
  vi.stubGlobal("createImageBitmap", async () => ({ width: 2400, height: 1200, close: vi.fn() }));
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      constructor(
        public width: number,
        public height: number,
      ) {}
      getContext() {
        return { drawImage: vi.fn() };
      }
      async convertToBlob() {
        return new Blob([new Uint8Array([255, 216, 255, 217])], { type: "image/jpeg" });
      }
    },
  );
  const text = send.getMockImplementation()!;
  send.mockImplementation(async (url, init) => {
    const request = JSON.parse(String(init.body));
    if (url.endsWith("/images/generations")) return Response.json({ data: [{ b64_json: "iVBORw0KGgo=" }] });
    if (Array.isArray(request.messages[1].content))
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: "Muted colors." } }] });
    const response = await (await text(url, init)).json();
    const content = JSON.parse(response.choices[0].message.content);
    Object.assign(content.groups[0].items[0], { level: "feature", comment: "Explore this layout." });
    response.choices[0].message.content = JSON.stringify(content);
    return Response.json(response);
  });
  return {
    schedule,
    send,
    row,
    run: () => previewDigest(digestConfirmation(normalizeDigestSchedule(schedule)), async () => [row]),
  };
}

it("separates compressed feature analysis from preset-only cover generation", async () => {
  const { run, send } = await mediaSetup();
  const result = await run();
  expect(result?.generatedCover).toMatch(/^data:image\/jpeg/);
  expect(result?.editorial.groups[0]?.items[0]?.comment).toContain("Muted colors.");
  expect(send).toHaveBeenCalledTimes(3);
  const bodies = send.mock.calls.map(([, init]) => String(init.body));
  expect(bodies[0]).not.toContain("image_url");
  expect(bodies[1]).toContain("data:image/jpeg");
  expect(bodies[1]).not.toContain("Private website");
  expect(bodies[2]).not.toMatch(/image_url|Private website|Muted colors|Design|https:/);
});
it.each([
  ["unknown", true],
  ["gpt-4.1-mini", false],
] as const)("skips screenshots for %s when body=%s", async (model, body) => {
  const { run, send } = await mediaSetup(model, body);
  expect((await run())?.generatedCover).toBeTruthy();
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[1]?.[0]).toMatch(/images\/generations$/);
});
it("ignores legacy media flags without explicit grants and never fetches remote pictures", async () => {
  const { run, send, schedule, row } = await mediaSetup();
  delete schedule.imageGrant;
  delete schedule.visionGrant;
  expect((await run())?.title).toBe("Design");
  schedule.visionGrant = schedule.authorization;
  row.cover.blob = undefined;
  row.cover.image = "https://remote.example/private";
  expect((await run())?.title).toBe("Design");
  expect(send).toHaveBeenCalledTimes(2);
});
it.each([new Error("image unavailable"), new DOMException("Timed out", "TimeoutError")])(
  "keeps validated text without retrying after cover failure (%s)",
  async (failure) => {
    const { run, send, schedule } = await mediaSetup();
    delete schedule.visionGrant;
    const respond = send.getMockImplementation()!;
    send.mockImplementationOnce(respond).mockRejectedValueOnce(failure);
    const result = await run();
    expect(result?.title).toBe("Design");
    expect(result?.generatedCover).toBeUndefined();
    expect(send).toHaveBeenCalledTimes(2);
  },
);
it("checks access between vision and cover calls", async () => {
  const { run, send, schedule } = await mediaSetup();
  const respond = send.getMockImplementation()!;
  send.mockImplementationOnce(respond).mockImplementationOnce(async (url, init) => {
    delete schedule.authorization;
    return respond(url, init);
  });
  expect(await run()).toBeNull();
  expect(send).toHaveBeenCalledTimes(2);
});

it("supports GPT-5.4 mini, keeps text on vision failure and honors independent cover opt-out", async () => {
  const { run, send, schedule } = await mediaSetup("gpt-5.4-mini");
  delete schedule.imageGrant;
  const text = send.getMockImplementation()!;
  send.mockImplementationOnce(text).mockRejectedValueOnce(new Error("vision unavailable"));
  const result = await run();
  expect(result?.editorial.groups[0]?.items[0]?.comment).toBe("Explore this layout.");
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[1]?.[1].body).toContain("image_url");
  expect(result?.generatedCover).toBeUndefined();
});

it("keeps an entirely excluded edition local without creating a failed retry", async () => {
  const { schedule, send } = await setup();
  Object.assign(browser, { alarms: { create: vi.fn(), clear: vi.fn() } });
  const createdAt = Date.now() - 3 * 86400000;
  schedule.automaticSince = createdAt - 1;
  schedule.options!.automatic = true;
  const row = item("private", { createdAt, originalUrl: "https://blocked.example/private" });
  try {
    await db.open();
    await db.savedItems.put({ ...row, tagIds: [], updatedAt: createdAt });
    await runDigestCycle();
    await runDigestCycle();
    expect(send).not.toHaveBeenCalled();
    expect(await digestRepository.jobs()).toEqual([]);
    expect(await digestRepository.list()).toMatchObject([{ entries: [{ id: "private" }] }]);
  } finally {
    await db.delete();
  }
});

it("changes the lead with focus, keeps the correct citations and never saves previews", async () => {
  const { schedule, send } = await setup();
  const rows = [item("Typography"), item("Grid"), item("Old Grid", { createdAt: 1 })];
  schedule.options!.includePast = false;
  const respond = send.getMockImplementation()!;
  send.mockImplementation(async (url, init) => {
    const payload = JSON.parse(JSON.parse(String(init.body)).messages[1].content);
    expect(payload.past).toEqual([]);
    const body = await (await respond(url, init)).json();
    const result = JSON.parse(body.choices[0].message.content);
    result.introduction = payload.current[0].title;
    result.groups[0].summary = "Two layout references";
    body.choices[0].message.content = JSON.stringify(result);
    return Response.json(body);
  });
  await db.open();
  try {
    for (const focus of ["Grid", "Typography"]) {
      schedule.options!.focus = focus;
      const result = await previewDigest(digestConfirmation(schedule), async () => rows);
      expect(result?.introduction).toBe(focus);
      expect(result?.editorial.groups[0]?.items.map((i) => i.entryId)).toEqual(result?.entries);
      expect(result?.entries[0]).toBe(focus);
    }
    expect(await digestRepository.list()).toEqual([]);
    expect(await digestRepository.jobs()).toEqual([]);
  } finally {
    await db.delete();
  }
});

it("skips vision if the selected cover disappears at the final preflight", async () => {
  const { schedule, send, row } = await mediaSetup();
  delete schedule.imageGrant;
  let reads = 0;
  const result = await previewDigest(digestConfirmation(normalizeDigestSchedule(schedule)), async () => {
    reads++;
    return [reads < 4 ? row : { ...row, cover: { ...row.cover, blob: undefined, isUserSelected: false } }];
  });
  expect(result?.title).toBe("Design");
  expect(send).toHaveBeenCalledTimes(1);
});

it.each(["custom", "zenmux"] as const)("routes both media calls through the saved %s ZenMux connection", async provider => {
  const { schedule, send, run } = await mediaSetup();
  const endpoint = "https://zenmux.ai/api/v1";
  const model = "openai/gpt-5.6-terra";
  const service = { ...defaultAiSettings, provider, model, endpoint, preferences: defaultPreferences };
  await saveAiSettings({ ...service, apiKey: "test-key", apiKeyStorage: "local" });
  schedule.authorization = schedule.visionGrant = digestTarget(service);
  schedule.options!.imageModel = "openai/gpt-image-2.5-flare";
  schedule.imageGrant = JSON.stringify([schedule.authorization, schedule.options!.imageModel]);
  const result = await run();
  expect(result?.generatedCover).toBeTruthy();
  expect(result?.editorial.groups[0]?.items[0]?.comment).toContain("Muted colors.");
  expect(send.mock.calls.map(([url]) => url)).toEqual([
    endpoint + "/chat/completions", endpoint + "/chat/completions", endpoint + "/images/generations",
  ]);
  expect(JSON.parse(String(send.mock.calls[2]![1].body)).model).toBe(schedule.options!.imageModel);
});

it.each(["completed", "partial", "error", "truncated"])(
  "handles a fragmented ZenMux %s stream without replaying any paid request",
  async (outcome) => {
    const { schedule, send, run } = await mediaSetup();
    const service = { ...defaultAiSettings, provider: "zenmux" as const, model: "openai/gpt-5.6-terra",
      endpoint: "https://zenmux.ai/api/v1", preferences: defaultPreferences };
    await saveAiSettings({ ...service, apiKey: "test-key", apiKeyStorage: "local" });
    schedule.authorization = digestTarget(service);
    delete schedule.visionGrant;
    schedule.options!.imageModel = "openai/gpt-image-2.5-flare";
    schedule.imageGrant = JSON.stringify([schedule.authorization, schedule.options!.imageModel]);
    const text = send.getMockImplementation()!;
    const chunks = [
      ': heartbeat\r\n\r\ndata: {"type":"image_generation.partial_image","b64_json":"iVBORw0KGgo="}\r\n\r',
      '\n',
      ...(outcome === "completed" ? ['event: image_generation.completed\ndata: {"type":"image_gener',
        'ation.completed","b64_json":"iVBORw0KGgo="}\n\n'] : []),
      ...(outcome === "error" ? ['data: {"error":{"code":"failed"}}\n\n'] : []),
      outcome === "truncated" ? 'data: {"type":' : 'data: [DONE]\n\n',
    ];
    send.mockImplementationOnce(text).mockImplementationOnce(async () =>
      new Response(new ReadableStream({
        start(controller) {
          for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
          controller.close();
        },
      }), { headers: { "Content-Type": "text/event-stream; charset=utf-8" } }),
    );
    const result = await run();
    expect(result?.title).toBe("Design");
    expect(Boolean(result?.generatedCover)).toBe(outcome === "completed");
    expect(send).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(send.mock.calls[1]![1].body))).toMatchObject({ stream: true, partial_images: 0, n: 1 });
  },
);

it("limits MV3 keepalive to the ZenMux cover request and clears it on failure", async () => {
  const { generateCover } = await import("./digestMedia");
  const getPlatformInfo = vi.fn(async () => ({}));
  vi.stubGlobal("browser", { runtime: { getPlatformInfo } });
  const send = vi.fn(async () => {
    await new Promise((resolve) => setTimeout(resolve, 45_000));
    throw new DOMException("Timed out", "TimeoutError");
  });
  vi.stubGlobal("fetch", send);
  vi.useFakeTimers();
  try {
    const settings = { ...defaultAiSettings, endpoint: "https://zenmux.ai/api/v1" };
    const options = { ...defaultDigestOptions, generation: "ai" as const, imageModel: "openai/gpt-image-2.5-flare" };
    const finished = expect(generateCover({ settings }, options, "Grid")).rejects.toMatchObject({ name: "TimeoutError" });
    await vi.advanceTimersByTimeAsync(45_000);
    await finished;
    expect(getPlatformInfo).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

it("prioritizes late focus matches in 100 scheduled saves and retains every citation locally", async () => {
  const { schedule, send } = await setup();
  const grant = new Date(2024, 1, 1, 12).getTime();
  schedule.options!.automatic = true;
  schedule.options!.focus = "keyboard";
  schedule.automaticSince = grant;
  const rows = Array.from({ length: 100 }, (_, i) =>
    item(i === 99 ? "keyboard navigation" : "Layout " + i, { createdAt: grant + i }));
  const edition = buildDigest("daily", grant, rows);
  const result = await generateDigest(digestConfirmation(schedule), async () => rows, { edition, grant });
  const data = JSON.parse(JSON.parse(String(send.mock.calls[0]![1].body)).messages[1].content);
  expect(data.current).toHaveLength(20);
  expect(data.current[0].title).toBe("keyboard navigation");
  if (!result || result === localOnlyDigest) throw Error("No edition");
  const ids = result.editorial.groups.flatMap(g => g.items.map(i => i.entryId));
  expect(ids).toHaveLength(100);
  expect(new Set(ids)).toEqual(new Set(rows.map(r => r.id)));
});

it("checks host access after recording the dispatch marker", async () => {
  const { schedule, contains, send } = await setup();
  const grant = new Date(2024, 1, 1, 12).getTime();
  schedule.options!.automatic = true;
  schedule.automaticSince = grant;
  const row = item("visible", { createdAt: grant });
  const result = await generateDigest(digestConfirmation(schedule), async () => [row], {
    edition: buildDigest("daily", grant, [row]),
    grant,
    beforeSend: async () => {
      contains.mockResolvedValue(false);
      return true;
    },
  });
  expect(result).toBeNull();
  expect(send).not.toHaveBeenCalled();
});

it("analyzes each eligible save in the authorized full issue and merges once", async () => {
  const { schedule, send } = await setup();
  const grant = new Date(2024, 1, 1, 12).getTime();
  Object.assign(schedule.options!, { automatic: true, wholeIssue: true, headlinePrompt: "Use the card headline style" });
  schedule.automaticSince = grant;
  expect(normalizeDigestSchedule(schedule).options?.wholeIssue).toBe(false);
  schedule.wholeIssueGrant = schedule.authorization;
  const rows = Array.from({ length: 95 }, (_, i) => item("Grid " + i, { createdAt: grant + i }));
  const edition = buildDigest("daily", grant, rows);
  const sizes: number[] = [];
  let duplicate = false;
  send.mockImplementation(async (_, init) => {
    const { current, topics } = JSON.parse(JSON.parse(String(init.body)).messages[1].content);
    sizes.push(current?.length ?? topics.length);
    const sources = topics?.map((e: { source: number }) => e.source).reverse();
    if (duplicate && sources) sources[0] = sources[1];
    const content = JSON.stringify({
      ...(current
        ? { picks: current.slice(0, 5).map(({ source, title }: { source: string; title: string }) => ({
            source, name: title,
          })) }
        : { title: "Layout", introduction: "Space", closing: "Compare grids." }),
      groups: current ? [{ title: "Grids", summary: null, items: current.map(({ source }: { source: string }) =>
        ({ source, level: "title", comment: "Compare grids.", related: null })) }]
        : [{ title: "Spacing", summary: null, sources }],
    });
    return Response.json({ choices: [{ message: { content } }] });
  });
  const run = () => generateDigest(digestConfirmation(schedule), async () => rows, { edition, grant });
  const result = await run();
  if (!result || result === localOnlyDigest) throw Error("No edition");
  expect(sizes).toEqual([20, 20, 20, 20, 15, 95]);
  expect(result.title).toBe("Layout");
  // The final plan reverses the notes. The last batch starts at 80 and nominates its first five.
  expect(result.editorial.picks?.map(pick => pick.entryId)).toEqual(result.entries.slice(80, 85).reverse());
  const prompts = send.mock.calls.map(([, init]) => JSON.parse(String(init.body)).messages[0].content);
  expect(prompts.filter(p => p.includes("Use the card headline style"))).toEqual([prompts[5]]);
  expect(result.editorial.groups[0]?.items).toHaveLength(95);
  expect(JSON.stringify(send.mock.calls)).not.toContain("PRIVATE");
  duplicate = true;
  expect(await run()).toBeNull();
  send.mockClear();
  const load = vi.fn(async () => {
    if (send.mock.calls.length) delete schedule.wholeIssueGrant;
    return rows;
  });
  expect(await generateDigest(digestConfirmation(schedule), load, { edition, grant })).toBeNull();
  expect(send).toHaveBeenCalledTimes(1);
});

it.each(["zh", "en"] as const)("keeps the same editorial guidance in %s previews and scheduled issues", async language => {
  const { schedule, send } = await setup();
  const grant = new Date(2024, 1, 1, 12).getTime();
  Object.assign(schedule.options!, { automatic: true, language });
  schedule.automaticSince = grant;
  const rows = [item("Gridline: layout editor", { createdAt: grant + 1 })];
  const edition = buildDigest("daily", grant, rows);
  const response = {
    title: language === "zh" ? "让网格决定留白" : "Let the Grid Shape the Space",
    introduction: "Gridline",
    picks: [{ source: "C1", name: "Gridline" }],
    closing: null,
    groups: [{ title: "Gridline", summary: null, items: [{
      source: "C1", level: "title", related: null,
      comment: language === "zh" ? "如何调整列间距？" : "How can you adjust the gutters?",
    }] }],
  };
  send.mockImplementation(async () => Response.json({ choices: [{ message: { content: JSON.stringify(response) } }] }));
  const confirmation = digestConfirmation(schedule);
  const preview = await previewDigest(confirmation, async () => rows);
  const issue = await generateDigest(confirmation, async () => rows, { edition, grant });
  expect(preview?.title).toBe(response.title);
  expect(preview?.editorial.picks?.[0]?.name).toBe("Gridline");
  expect(preview?.editorial.groups[0]?.items[0]?.comment).toBe(response.groups[0]?.items[0]?.comment);
  expect(issue).toMatchObject({ title: response.title, editorial: preview?.editorial });
  const prompts = send.mock.calls.map(([, init]) => JSON.parse(String(init.body)).messages[0].content);
  expect(prompts).toEqual([prompts[0], prompts[0]]);
  for (const guidance of Object.values(digestPrompts[language])) expect(prompts[0]).toContain(guidance);
});

it("does not buy a cover for a scheduled issue with a legacy image grant", async () => {
  const { schedule, send } = await setup();
  const grant = new Date(2024, 1, 1, 12).getTime();
  const row = item("visible", { createdAt: grant });
  const edition = buildDigest("daily", grant, [row]);
  schedule.options!.automatic = true;
  schedule.options!.generation = "ai";
  schedule.automaticSince = grant;
  schedule.imageGrant = JSON.stringify([schedule.authorization, schedule.options!.imageModel]);
  const result = await generateDigest(digestConfirmation(schedule), async () => [row], {edition, grant});
  expect(result).toMatchObject({title:"Design"});
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]?.[0]).not.toContain("/images/generations");
});
