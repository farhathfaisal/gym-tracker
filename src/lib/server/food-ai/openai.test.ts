import { describe, expect, it, vi } from "vitest";
import { createOpenAiFoodAnalyzer, DEFAULT_OPENAI_MODEL } from "@/lib/server/food-ai/openai";
import { FoodAiError } from "@/lib/server/food-ai/types";

const KEY = "test-key-not-real";

function completed(content: object[]) {
  return { status: "completed", output: [{ type: "reasoning" }, { type: "message", content }] };
}

function answer(items: unknown) {
  return completed([{ type: "output_text", text: JSON.stringify({ items }) }]);
}

function setup(body: unknown, status = 200, model?: string) {
  const send = vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  const analyzer = createOpenAiFoodAnalyzer({ apiKey: KEY, model, fetch: send });
  return {
    run: (photo: { mediaType: string; base64: string } | null = null) =>
      analyzer.analyze({ text: "two eggs", photo }, new AbortController().signal),
    sent: () => JSON.parse(send.mock.calls[0][1]!.body as string),
    send,
  };
}

async function reason(run: Promise<unknown>) {
  const error = await run.catch((failure) => failure);
  expect(error).toBeInstanceOf(FoodAiError);
  return (error as FoodAiError).reason;
}

describe("OpenAI food analyzer", () => {
  it("asks for strict structured output, without storing it, and rounds calories", async () => {
    const { run, sent, send } = setup(answer([{ name: " Eggs ", portion: "2 large", calories: 143.6 }]));
    expect(await run()).toEqual([{ name: "Eggs", portion: "2 large", calories: 144 }]);
    expect(send.mock.calls[0][0]).toBe("https://api.openai.com/v1/responses");
    expect(sent()).toMatchObject({
      model: DEFAULT_OPENAI_MODEL,
      store: false,
      text: { format: { type: "json_schema", strict: true } },
      input: [{ role: "user", content: [{ type: "input_text", text: "two eggs" }] }],
    });
  });

  it("sends a photo as a data URL and uses the configured model", async () => {
    const { run, sent } = setup(answer([]), 200, "other-model");
    expect(await run({ mediaType: "image/jpeg", base64: "abc" })).toEqual([]);
    expect(sent().model).toBe("other-model");
    expect(sent().input[0].content[1]).toMatchObject({
      type: "input_image",
      image_url: "data:image/jpeg;base64,abc",
    });
  });

  it.each([
    [401, "invalid_api_key", "credentials"],
    [429, "insufficient_quota", "quota"],
    [429, "credit_balance_exhausted", "quota"],
    [429, "rate_limit_exceeded", "busy"],
    [500, "server_error", "failed"],
  ])("maps HTTP %i %s to %s", async (status, code, expected) => {
    expect(await reason(setup({ error: { code } }, status).run())).toBe(expected);
  });

  it("refuses refusals, cut-off answers and unusable items", async () => {
    expect(await reason(setup(completed([{ type: "refusal", refusal: "no" }])).run())).toBe("refused");
    expect(await reason(setup({ status: "incomplete", output: [] }).run())).toBe("failed");
    expect(await reason(setup(completed([{ type: "output_text", text: "{" }])).run())).toBe("failed");
    for (const item of [null, { name: "", calories: 1 }, { name: "x", calories: -1 }, { name: "x", calories: 1e9 }]) {
      expect(await reason(setup(answer([item])).run())).toBe("failed");
    }
  });

  it("reports a timeout", async () => {
    const analyzer = createOpenAiFoodAnalyzer({
      apiKey: KEY,
      fetch: async (_url, init) => {
        init!.signal!.throwIfAborted();
        return Response.json({});
      },
    });
    expect(await reason(analyzer.analyze({ text: "a", photo: null }, AbortSignal.abort()))).toBe("timeout");
  });
});
