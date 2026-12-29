import { NextResponse } from "next/server";
import { parseNutritionOp } from "@/lib/nutrition";
import { NutritionSetupError } from "@/lib/nutrition-repository";
import { refreshSession, requireSession } from "@/lib/server/guard";
import { nutritionRepository } from "@/lib/server/nutrition-data";

function failure(error: unknown, fallback: string) {
  if (error instanceof NutritionSetupError) {
    return NextResponse.json({ error: "setup" }, { status: 503 });
  }
  console.error("nutrition", error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function GET(request: Request) {
  const denied = await requireSession(request);
  if (denied) return denied;
  try {
    const snapshot = await nutritionRepository().load();
    return refreshSession(request, NextResponse.json(snapshot));
  } catch (error) {
    return failure(error, "Couldn’t load your food log");
  }
}

export async function POST(request: Request) {
  const denied = await requireSession(request);
  if (denied) return denied;
  const op = parseNutritionOp(await request.json().catch(() => null));
  if (!op) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    await nutritionRepository().apply(op);
    return refreshSession(request, NextResponse.json({ ok: true }));
  } catch (error) {
    return failure(error, "Couldn’t save");
  }
}
