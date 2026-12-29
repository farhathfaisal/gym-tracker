import { NextResponse } from "next/server";
import { MAX_FOOD_TEXT, MAX_PHOTO_BYTES } from "@/lib/nutrition";
import { foodAnalyzer } from "@/lib/server/food-ai";
import { FoodAiError, type FoodAiFailure, type FoodPhoto } from "@/lib/server/food-ai/types";
import { refreshSession, requireSession } from "@/lib/server/guard";
import { readLimited, sniffImage } from "@/lib/server/upload";

export const maxDuration = 60;

const TIMEOUT_MS = 50_000;
const FORM_OVERHEAD = 16 * 1024;
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 20;

/** Per server instance, like the passcode limiter. The hard cap is the OpenAI project budget. */
let recent: number[] = [];

const FAILURES: Record<FoodAiFailure, { status: number; error: string }> = {
  credentials: { status: 502, error: "The AI key was refused. Check it in the server settings." },
  quota: { status: 502, error: "The AI account is out of credit." },
  busy: { status: 503, error: "The AI is busy. Try again shortly." },
  refused: { status: 422, error: "The AI couldn’t estimate that. Try describing it differently." },
  timeout: { status: 504, error: "The AI took too long. Try again." },
  failed: { status: 502, error: "The AI estimate didn’t work. Try again." },
};

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function GET(request: Request) {
  const denied = await requireSession(request);
  if (denied) return denied;
  return NextResponse.json({ ready: foodAnalyzer() !== null });
}

export async function POST(request: Request) {
  const denied = await requireSession(request);
  if (denied) return denied;

  const analyzer = foodAnalyzer();
  if (!analyzer) return fail(503, "AI estimates aren’t set up yet.");

  const body = await readLimited(request, MAX_PHOTO_BYTES + FORM_OVERHEAD);
  if (!body) return fail(413, "That photo is too large.");

  let form: FormData;
  try {
    form = await new Response(Buffer.from(body), {
      headers: { "content-type": request.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    return fail(400, "Bad request");
  }

  const rawText = form.get("text");
  const text = typeof rawText === "string" ? rawText.trim() : "";
  if (text.length > MAX_FOOD_TEXT) return fail(400, "That description is too long.");

  let photo: FoodPhoto | null = null;
  const file = form.get("photo");
  if (file instanceof File) {
    if (file.size > MAX_PHOTO_BYTES) return fail(413, "That photo is too large.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mediaType = sniffImage(bytes);
    if (!mediaType) return fail(415, "Use a JPEG, PNG or WebP photo.");
    photo = { mediaType, base64: Buffer.from(bytes).toString("base64") };
  }
  if (!text && !photo) return fail(400, "Describe the food or add a photo.");

  const now = Date.now();
  recent = recent.filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    return fail(429, "That’s a lot of estimates. Wait a few minutes, or enter it yourself.");
  }
  recent.push(now);

  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(TIMEOUT_MS)]);
    const items = await analyzer.analyze({ text, photo }, signal);
    return refreshSession(request, NextResponse.json({ items }));
  } catch (error) {
    console.error("food estimate", error instanceof FoodAiError ? error.message : "unexpected error");
    const { status, error: message } = FAILURES[error instanceof FoodAiError ? error.reason : "failed"];
    return fail(status, message);
  }
}
