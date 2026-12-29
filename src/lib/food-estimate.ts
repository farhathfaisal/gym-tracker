import { sessionFetch } from "@/lib/http-repository";
import type { FoodEstimate } from "@/lib/nutrition";

const MAX_EDGE = 1600;

/** Shrinks a camera photo and re-encodes it as JPEG, which also drops its location data. */
export async function preparePhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) throw new Error("No image");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function estimatesReady(): Promise<boolean> {
  const response = await sessionFetch("/api/nutrition/analyze");
  if (!response.ok) throw new Error("network");
  return ((await response.json()) as { ready: boolean }).ready;
}

export async function estimateFood(text: string, photo: Blob | null): Promise<FoodEstimate[]> {
  const form = new FormData();
  form.set("text", text);
  if (photo) form.set("photo", photo, "food.jpg");
  let response: Response;
  try {
    response = await sessionFetch("/api/nutrition/analyze", { method: "POST", body: form });
  } catch (error) {
    if (error instanceof Error && error.message === "locked") throw error;
    throw new Error("No connection. Try again, or enter it yourself.");
  }
  const body = (await response.json().catch(() => null)) as {
    items?: FoodEstimate[];
    error?: string;
  } | null;
  if (!response.ok || !body?.items) {
    throw new Error(body?.error ?? "The AI estimate didn’t work. Try again.");
  }
  return body.items;
}
