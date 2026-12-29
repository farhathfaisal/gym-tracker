"use client";

import { useRef, useState } from "react";
import { AppSheet } from "@/components/app-sheet";
import { FoodFields } from "@/components/food-fields";
import { CameraIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { estimateFood, preparePhoto } from "@/lib/food-estimate";
import { haptic } from "@/lib/haptics";
import {
  blankDraft,
  draftTotal,
  draftValid,
  formatCalories,
  MAX_FOOD_TEXT,
  MAX_FOODS_PER_SAVE,
  type FoodDraft,
  type FoodSource,
} from "@/lib/nutrition";

type Photo = { blob: Blob; url: string };

export function AddFoodSheet({
  open,
  dayLabel,
  aiReady,
  onClose,
  onSave,
  onLocked,
}: {
  open: boolean;
  dayLabel: string;
  /** Null while unknown, for example with no connection. */
  aiReady: boolean | null;
  onClose: () => void;
  onSave: (drafts: FoodDraft[], source: FoodSource) => void;
  onLocked: () => void;
}) {
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [drafts, setDrafts] = useState<FoodDraft[] | null>(null);
  const [source, setSource] = useState<FoodSource>("manual");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function changePhoto(next: Photo | null) {
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto(next);
  }

  function reset() {
    setText("");
    changePhoto(null);
    setDrafts(null);
    setError(null);
  }

  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const blob = await preparePhoto(file);
      changePhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("That photo couldn’t be opened. Try another one.");
    }
  }

  function enterManually() {
    setSource("manual");
    setDrafts([{ ...blankDraft(), name: text.trim().slice(0, 120) }]);
    setError(null);
  }

  async function estimate() {
    setBusy(true);
    setError(null);
    try {
      const items = await estimateFood(text.trim(), photo?.blob ?? null);
      if (items.length === 0) {
        setError("No food found. Add more detail, or enter it yourself.");
        return;
      }
      setSource(photo ? "photo" : "text");
      setDrafts(
        items.map((item) => ({
          key: crypto.randomUUID(),
          name: item.name,
          portion: item.portion,
          calories: String(item.calories),
        })),
      );
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "";
      if (message === "locked") onLocked();
      else setError(message);
    } finally {
      setBusy(false);
    }
  }

  function update(next: FoodDraft) {
    setDrafts((current) => current?.map((item) => (item.key === next.key ? next : item)) ?? null);
  }

  return (
    <AppSheet
      open={open}
      title={drafts ? (source === "manual" ? "Enter food" : "Check the estimate") : "Add food"}
      closeLabel="Close"
      onClose={onClose}
    >
      {drafts ? (
        <>
          {source !== "manual" ? (
            <p className="text-sm text-muted-foreground">
              These are AI estimates and can be well off. Fix anything that looks wrong before
              saving.
            </p>
          ) : null}
          {drafts.map((draft, index) => (
            <div key={draft.key} className="flex flex-col gap-3">
              {index > 0 ? <Separator /> : null}
              <FoodFields draft={draft} onChange={update} />
              {drafts.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="touch"
                  className="-mt-1 w-fit px-2 text-muted-foreground"
                  onClick={() => setDrafts(drafts.filter((item) => item.key !== draft.key))}
                >
                  Remove {draft.name.trim() || "this item"}
                </Button>
              ) : null}
            </div>
          ))}
          {drafts.length < MAX_FOODS_PER_SAVE ? (
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={() => setDrafts([...drafts, blankDraft()])}
            >
              Add another item
            </Button>
          ) : null}
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-muted-foreground">Total</span>
            <span className="font-heading text-xl font-semibold tabular-nums">
              {formatCalories(draftTotal(drafts))} cal
            </span>
          </div>
          <Button
            type="button"
            size="touch"
            disabled={drafts.length === 0 || !drafts.every(draftValid)}
            onClick={() => {
              onSave(drafts, source);
              haptic("tick");
              reset();
            }}
          >
            Save to {dayLabel}
          </Button>
          <Button type="button" variant="ghost" size="touch" onClick={() => setDrafts(null)}>
            Back
          </Button>
        </>
      ) : (
        <>
          <Field>
            <FieldLabel htmlFor="food-text">What did you eat or drink?</FieldLabel>
            <Textarea
              id="food-text"
              className="min-h-24 text-base"
              value={text}
              maxLength={MAX_FOOD_TEXT}
              disabled={busy}
              placeholder="Two eggs on toast with butter and a flat white"
              onChange={(event) => setText(event.target.value)}
            />
            <FieldDescription>Amounts and brands make the estimate better.</FieldDescription>
          </Field>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="Food photo"
            tabIndex={-1}
            onChange={(event) => {
              void choosePhoto(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          {photo ? (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimise */}
              <img
                src={photo.url}
                alt="Food to estimate"
                className="size-24 rounded-xl border border-border/70 object-cover"
              />
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                >
                  Change photo
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="touch"
                  disabled={busy}
                  onClick={() => changePhoto(null)}
                >
                  Remove photo
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="touch"
              disabled={busy || aiReady === false}
              onClick={() => fileRef.current?.click()}
            >
              <CameraIcon />
              Add a photo
            </Button>
          )}

          {error ? <FieldError>{error}</FieldError> : null}
          {aiReady === false ? (
            <p className="text-sm text-muted-foreground">
              AI estimates aren’t set up yet. You can still enter calories yourself.
            </p>
          ) : (
            <Button
              type="button"
              size="touch"
              disabled={busy || (!text.trim() && !photo)}
              onClick={() => void estimate()}
            >
              {busy ? "Estimating…" : "Estimate calories"}
            </Button>
          )}
          <Button
            type="button"
            variant={aiReady === false ? "default" : "ghost"}
            size="touch"
            disabled={busy}
            onClick={enterManually}
          >
            Enter calories myself
          </Button>
          {aiReady === false ? null : (
            <p className="text-xs text-muted-foreground">
              Your text and photo are sent to OpenAI for the estimate. The photo isn’t kept in this
              app.
            </p>
          )}
        </>
      )}
    </AppSheet>
  );
}
