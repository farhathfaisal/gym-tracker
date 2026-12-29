import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_PHOTO_BYTES } from "@/lib/nutrition";
import { createSessionToken } from "@/lib/session";

let token: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (token ? { value: token } : undefined) }),
}));

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const URL_BASE = "http://localhost/api/nutrition";

function analyzeRequest(fields: Record<string, string | Blob>) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  return new Request(`${URL_BASE}/analyze`, { method: "POST", body });
}

let analyze: typeof import("@/app/api/nutrition/analyze/route");
let store: typeof import("@/app/api/nutrition/route");
const openai = vi.fn<typeof fetch>();

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv("SESSION_SECRET", "s".repeat(32));
  vi.stubEnv("GYM_DATA", "mock");
  vi.stubEnv("FOOD_AI", "");
  vi.stubEnv("OPENAI_API_KEY", "test-key-not-real");
  vi.stubGlobal("fetch", openai);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  openai.mockReset();
  openai.mockImplementation(async () =>
    Response.json({
      status: "completed",
      output: [
        {
          type: "message",
          content: [
            { type: "output_text", text: '{"items":[{"name":"Egg","portion":"1","calories":72}]}' },
          ],
        },
      ],
    }),
  );
  token = await createSessionToken();
  analyze = await import("@/app/api/nutrition/analyze/route");
  store = await import("@/app/api/nutrition/route");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("without a session", () => {
  it.each([undefined, "forged.token"])("refuses everything (cookie %s)", async (value) => {
    token = value;
    const responses = await Promise.all([
      store.GET(new Request(URL_BASE)),
      store.POST(new Request(URL_BASE, { method: "POST", body: "{}" })),
      analyze.GET(new Request(`${URL_BASE}/analyze`)),
      analyze.POST(analyzeRequest({ text: "egg" })),
    ]);
    expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401]);
    expect(openai).not.toHaveBeenCalled();
  });
});

describe("estimates", () => {
  it("estimates from text and a photo", async () => {
    const response = await analyze.POST(analyzeRequest({ text: "egg", photo: new Blob([JPEG]) }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ items: [{ name: "Egg", portion: "1", calories: 72 }] });
    expect(openai.mock.calls[0][1]!.body).toContain("data:image/jpeg;base64,");
  });

  it("refuses bad input before calling the AI", async () => {
    const status = async (fields: Record<string, string | Blob>) =>
      (await analyze.POST(analyzeRequest(fields))).status;
    expect(await status({ text: "  " })).toBe(400);
    expect(await status({ text: "x".repeat(1001) })).toBe(400);
    expect(await status({ photo: new Blob(["<svg/>"], { type: "image/png" }) })).toBe(415);
    expect(await status({ photo: new Blob([JPEG, new Uint8Array(MAX_PHOTO_BYTES)]) })).toBe(413);
    expect(openai).not.toHaveBeenCalled();
  });

  it("stops reading an oversized body that doesn't declare its length", async () => {
    let sent = 0;
    const body = new ReadableStream({
      pull(controller) {
        sent += 1;
        controller.enqueue(new Uint8Array(1024 * 1024));
      },
    });
    const response = await analyze.POST(
      new Request(`${URL_BASE}/analyze`, { method: "POST", body, duplex: "half" } as RequestInit),
    );
    expect(response.status).toBe(413);
    expect(sent).toBeLessThan(10);
  });

  it("limits how many estimates run", async () => {
    for (let count = 0; count < 20; count += 1) {
      expect((await analyze.POST(analyzeRequest({ text: "egg" }))).status).toBe(200);
    }
    expect((await analyze.POST(analyzeRequest({ text: "egg" }))).status).toBe(429);
    expect(openai).toHaveBeenCalledTimes(20);
  });

  it("hides upstream detail from the browser", async () => {
    openai.mockImplementation(async () =>
      Response.json({ error: { code: "invalid_api_key", message: "secret detail" } }, { status: 401 }),
    );
    const response = await analyze.POST(analyzeRequest({ text: "egg" }));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("secret detail");
  });

  it("says so when no key is set, while saving food still works", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(await (await analyze.GET(new Request(`${URL_BASE}/analyze`))).json()).toEqual({ ready: false });
    expect((await analyze.POST(analyzeRequest({ text: "egg" }))).status).toBe(503);

    const op = { kind: "save-weight", date: "2020-01-01", weight: 80 };
    const saved = await store.POST(new Request(URL_BASE, { method: "POST", body: JSON.stringify(op) }));
    expect(saved.status).toBe(200);
    const snapshot = await (await store.GET(new Request(URL_BASE))).json();
    expect(snapshot.weights[0]).toEqual({ date: "2020-01-01", weight: 80 });
  });
});

it("refuses an invalid edit", async () => {
  const response = await store.POST(
    new Request(URL_BASE, { method: "POST", body: JSON.stringify({ kind: "set-target", target: -5 }) }),
  );
  expect(response.status).toBe(400);
});
