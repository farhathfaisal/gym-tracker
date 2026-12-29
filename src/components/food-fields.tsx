"use client";

import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  formatCalories,
  MAX_CALORIES,
  MAX_NAME,
  MAX_PORTION,
  parseCalories,
  type FoodDraft,
} from "@/lib/nutrition";

export function FoodFields({
  draft,
  onChange,
}: {
  draft: FoodDraft;
  onChange: (draft: FoodDraft) => void;
}) {
  const invalid = draft.calories.trim() !== "" && parseCalories(draft.calories) === null;
  return (
    <FieldGroup className="gap-3">
      <Field>
        <FieldLabel htmlFor={`name-${draft.key}`}>Food or drink</FieldLabel>
        <Input
          id={`name-${draft.key}`}
          className="h-11 text-base"
          value={draft.name}
          maxLength={MAX_NAME}
          placeholder="Chicken wrap"
          autoComplete="off"
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
        />
      </Field>
      <div className="flex items-start gap-3">
        <Field className="min-w-0 flex-1">
          <FieldLabel htmlFor={`portion-${draft.key}`}>Portion (optional)</FieldLabel>
          <Input
            id={`portion-${draft.key}`}
            className="h-11 text-base"
            value={draft.portion}
            maxLength={MAX_PORTION}
            placeholder="1 large"
            autoComplete="off"
            onChange={(event) => onChange({ ...draft, portion: event.target.value })}
          />
        </Field>
        <Field className="w-28" data-invalid={invalid || undefined}>
          <FieldLabel htmlFor={`calories-${draft.key}`}>Calories</FieldLabel>
          <Input
            id={`calories-${draft.key}`}
            className="h-11 text-base tabular-nums"
            inputMode="numeric"
            value={draft.calories}
            placeholder="0"
            autoComplete="off"
            aria-invalid={invalid || undefined}
            onChange={(event) => onChange({ ...draft, calories: event.target.value })}
          />
        </Field>
      </div>
      {invalid ? (
        <FieldError>Use a whole number up to {formatCalories(MAX_CALORIES)}.</FieldError>
      ) : null}
    </FieldGroup>
  );
}
