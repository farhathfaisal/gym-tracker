"use client";

import { useState } from "react";
import { AppSheet } from "@/components/app-sheet";
import { WeightChart } from "@/components/chart";
import { useNutrition } from "@/components/nutrition-provider";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { addDays, formatDay, formatWeight } from "@/lib/domain";
import { haptic } from "@/lib/haptics";
import {
  isDate,
  MAX_BODY_WEIGHT,
  MIN_BODY_WEIGHT,
  parseBodyWeight,
  type BodyWeight,
} from "@/lib/nutrition";

const RANGES = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "all", label: "All" },
];
const FIRST_ROWS = 14;

export function WeightPanel({ today }: { today: string }) {
  const { weights, api } = useNutrition();
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [raw, setRaw] = useState("");
  const [range, setRange] = useState("90");
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<BodyWeight | null>(null);

  const date = pickedDate ?? today;
  const parsed = parseBodyWeight(raw);
  const existing = weights.find((item) => item.date === date);
  const latest = weights[weights.length - 1];
  const from = range === "all" ? "" : addDays(today, -Number(range));
  const charted = weights.filter((item) => item.date >= from);
  const history = [...weights].reverse();

  function save() {
    if (parsed === null) return;
    api.saveWeight({ date, weight: parsed });
    haptic("tick");
    setRaw("");
    setPickedDate(null);
  }

  return (
    <div className="flex flex-col gap-5">
      <form
        className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card/80 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <FieldGroup className="flex-row gap-3">
          <WeightField id="body-weight" value={raw} onChange={setRaw} last={latest?.weight} />
          <Field className="min-w-0 flex-1">
            <FieldLabel htmlFor="body-weight-date">Date</FieldLabel>
            <Input
              id="body-weight-date"
              type="date"
              className="h-11 text-base"
              value={date}
              max={today}
              onChange={(event) => setPickedDate(event.target.value || null)}
            />
          </Field>
        </FieldGroup>
        {existing ? (
          <FieldDescription>
            Replaces the {formatWeight(existing.weight)} kg saved for this date.
          </FieldDescription>
        ) : null}
        <Button
          type="submit"
          size="touch"
          disabled={parsed === null || !isDate(date) || date > today}
        >
          Save weight
        </Button>
      </form>

      <div className="flex flex-col gap-3">
        <ToggleGroup
          value={[range]}
          deselectable={false}
          spacing={2}
          aria-label="Chart range"
          onValueChange={(next) => {
            if (next[0]) setRange(next[0]);
          }}
        >
          {RANGES.map((item) => (
            <ToggleGroupItem key={item.value} value={item.value} className="h-9 px-3 text-sm">
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {weights.length > 0 && charted.length === 0 ? (
          <p className="text-sm text-muted-foreground">No weight logged in this range.</p>
        ) : (
          <WeightChart points={charted} today={today} spacing="time" />
        )}
      </div>

      {history.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h2 className="font-heading text-base font-semibold tracking-tight">History</h2>
          <div className="flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/50">
            {history.slice(0, showAll ? undefined : FIRST_ROWS).map((item, index) => (
              <div key={item.date}>
                {index > 0 ? <Separator /> : null}
                <Button
                  type="button"
                  variant="ghost"
                  className="h-12 w-full justify-between rounded-none px-3.5 text-sm"
                  aria-label={`Edit ${formatWeight(item.weight)} kg from ${formatDay(item.date, today)}`}
                  onClick={() => setEditing(item)}
                >
                  <span>{formatDay(item.date, today)}</span>
                  <span className="tabular-nums">{formatWeight(item.weight)} kg</span>
                </Button>
              </div>
            ))}
          </div>
          {!showAll && history.length > FIRST_ROWS ? (
            <Button type="button" variant="ghost" size="touch" onClick={() => setShowAll(true)}>
              Show all {history.length}
            </Button>
          ) : null}
        </div>
      ) : null}

      <AppSheet
        open={editing !== null}
        title={editing ? `Weight · ${formatDay(editing.date, today)}` : "Weight"}
        closeLabel="Cancel"
        onClose={() => setEditing(null)}
      >
        {editing ? (
          <EditWeight
            key={editing.date}
            weight={editing.weight}
            onSave={(weight) => {
              api.saveWeight({ date: editing.date, weight });
              haptic("tick");
              setEditing(null);
            }}
            onDelete={() => {
              api.deleteWeight(editing.date);
              haptic("warn");
              setEditing(null);
              toast(`Deleted ${formatWeight(editing.weight)} kg`, {
                duration: 8000,
                action: { label: "Undo", onAction: () => api.saveWeight(editing) },
              });
            }}
          />
        ) : null}
      </AppSheet>
    </div>
  );
}

function WeightField({
  id,
  value,
  onChange,
  last,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  last?: number;
}) {
  const invalid = value.trim() !== "" && parseBodyWeight(value) === null;
  return (
    <Field className="min-w-0 flex-1" data-invalid={invalid || undefined}>
      <FieldLabel htmlFor={id}>Body weight (kg)</FieldLabel>
      <Input
        id={id}
        className="h-11 text-base tabular-nums"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        placeholder={last === undefined ? undefined : `Last ${formatWeight(last)}`}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {invalid ? (
        <FieldError>
          Use {MIN_BODY_WEIGHT} to {MAX_BODY_WEIGHT} kg.
        </FieldError>
      ) : null}
    </Field>
  );
}

function EditWeight({
  weight,
  onSave,
  onDelete,
}: {
  weight: number;
  onSave: (weight: number) => void;
  onDelete: () => void;
}) {
  const [raw, setRaw] = useState(formatWeight(weight));
  const parsed = parseBodyWeight(raw);
  return (
    <>
      <WeightField id="edit-body-weight" value={raw} onChange={setRaw} />
      <Button
        type="button"
        size="touch"
        disabled={parsed === null}
        onClick={() => parsed !== null && onSave(parsed)}
      >
        Save changes
      </Button>
      <Button type="button" variant="destructive" size="touch" onClick={onDelete}>
        Delete weight
      </Button>
    </>
  );
}
