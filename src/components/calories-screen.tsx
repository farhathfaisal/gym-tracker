"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AddFoodSheet } from "@/components/add-food-sheet";
import { AppSheet } from "@/components/app-sheet";
import { FoodFields } from "@/components/food-fields";
import { ChevronLeft, ChevronRight, PlusIcon } from "@/components/icons";
import { useNutrition } from "@/components/nutrition-provider";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { WeightPanel } from "@/components/weight-panel";
import { addDays, formatDay, melbourneToday } from "@/lib/domain";
import { estimatesReady } from "@/lib/food-estimate";
import { haptic } from "@/lib/haptics";
import {
  draftValid,
  foodsOn,
  formatCalories,
  historyStart,
  isDate,
  loggedTime,
  MAX_TARGET,
  parseCalories,
  parseWholeNumber,
  summarizeWeek,
  totalCalories,
  weekDays,
  type FoodDraft,
  type FoodEntry,
  type FoodSource,
} from "@/lib/nutrition";
import { cn } from "@/lib/utils";

export function CaloriesScreen({ embedded = false }: { embedded?: boolean }) {
  const nutrition = useNutrition();
  const router = useRouter();
  const today = melbourneToday();
  const earliest = historyStart(today);
  const [tab, setTab] = useState("day");
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [editing, setEditing] = useState<FoodEntry | null>(null);
  const [settingTarget, setSettingTarget] = useState(false);
  const date = picked ?? today;
  const ready = nutrition.status === "ready";

  function show(next: string) {
    setPicked(next >= today ? null : next < earliest ? earliest : next);
  }

  function startAdding() {
    setAdding(true);
    estimatesReady().then(setAiReady, () => setAiReady(null));
  }

  function saveDrafts(drafts: FoodDraft[], source: FoodSource) {
    const now = Date.now();
    nutrition.api.saveFoods(
      drafts.map((draft, index) => ({
        id: crypto.randomUUID(),
        date,
        ...draftValues(draft),
        source,
        createdAt: new Date(now + index).toISOString(),
      })),
    );
    setAdding(false);
  }

  function remove(food: FoodEntry) {
    nutrition.api.deleteFood(food.id);
    haptic("warn");
    setEditing(null);
    toast(`Deleted ${food.name}`, {
      duration: 8000,
      action: { label: "Undo", onAction: () => nutrition.api.saveFoods([food]) },
    });
  }

  return (
    <div className="screen">
      <div className="scroller home with-fab flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          {!embedded ? (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="-ml-2 h-10 w-fit gap-1 px-2"
              onClick={() => router.push("/")}
            >
              <ChevronLeft />
              <strong>Workouts</strong>
            </Button>
          ) : null}
          <h1 className="font-heading text-3xl font-bold tracking-tight">Calories</h1>
        </div>

        <SyncNote />

        {nutrition.status === "loading" ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-11 w-full rounded-lg" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : null}

        {nutrition.status === "error" ? (
          <Empty className="border border-dashed border-border/80 bg-card/40 py-10">
            <EmptyHeader>
              <EmptyTitle>Couldn’t load your food log</EmptyTitle>
              <EmptyDescription>
                {nutrition.problem === "setup"
                  ? "Its database tables haven’t been created yet."
                  : "Check the connection and try again."}
              </EmptyDescription>
            </EmptyHeader>
            <Button size="touch" onClick={() => void nutrition.api.sync()}>
              Try again
            </Button>
          </Empty>
        ) : null}

        {ready ? (
          <Tabs value={tab} onValueChange={(next) => next && setTab(next)} className="gap-4">
            <TabsList aria-label="Calories view" className="h-11! w-full">
              <TabsTrigger value="day" className="text-sm">
                Day
              </TabsTrigger>
              <TabsTrigger value="week" className="text-sm">
                Week
              </TabsTrigger>
              <TabsTrigger value="weight" className="text-sm">
                Weight
              </TabsTrigger>
            </TabsList>
            <TabsContent value="day" className="flex flex-col gap-4">
              <Stepper
                label={formatDay(date, today)}
                unit="day"
                canGoBack={date > earliest}
                canGoForward={date < today}
                onStep={(direction) => show(addDays(date, direction))}
              />
              <DayPanel
                foods={foodsOn(nutrition.foods, date)}
                target={nutrition.target}
                onEdit={setEditing}
                onTarget={() => setSettingTarget(true)}
              />
            </TabsContent>
            <TabsContent value="week" className="flex flex-col gap-4">
              <Stepper
                label={weekLabel(date, today)}
                unit="week"
                canGoBack={weekDays(date)[0] > earliest}
                canGoForward={weekDays(date)[6] < today}
                onStep={(direction) => show(addDays(date, direction * 7))}
              />
              <WeekPanel
                foods={nutrition.foods}
                target={nutrition.target}
                date={date}
                today={today}
                onDay={(day) => {
                  show(day);
                  setTab("day");
                }}
              />
            </TabsContent>
            <TabsContent value="weight">
              <WeightPanel today={today} />
            </TabsContent>
          </Tabs>
        ) : null}
      </div>

      {ready && tab === "day" ? (
        <Button
          type="button"
          className="fab size-14 rounded-full p-0 shadow-lg"
          aria-label="Add food"
          onClick={startAdding}
        >
          <PlusIcon />
        </Button>
      ) : null}

      <AddFoodSheet
        open={adding}
        dayLabel={formatDay(date, today)}
        aiReady={aiReady}
        onClose={() => setAdding(false)}
        onSave={saveDrafts}
        onLocked={() => void nutrition.api.sync()}
      />

      <AppSheet
        open={editing !== null}
        title="Edit food"
        closeLabel="Cancel"
        onClose={() => setEditing(null)}
      >
        {editing ? (
          <EditFood
            key={editing.id}
            food={editing}
            earliest={earliest}
            today={today}
            onSave={(food) => {
              nutrition.api.saveFoods([food]);
              haptic("tick");
              setEditing(null);
            }}
            onDelete={() => remove(editing)}
          />
        ) : null}
      </AppSheet>

      <AppSheet
        open={settingTarget}
        title="Daily calorie target"
        closeLabel="Cancel"
        onClose={() => setSettingTarget(false)}
      >
        {settingTarget ? (
          <TargetForm
            target={nutrition.target}
            onSave={(target) => {
              nutrition.api.setTarget(target);
              haptic("select");
              setSettingTarget(false);
            }}
          />
        ) : null}
      </AppSheet>
    </div>
  );
}

function draftValues(draft: FoodDraft) {
  return {
    name: draft.name.trim(),
    portion: draft.portion.trim() || null,
    calories: parseCalories(draft.calories) ?? 0,
  };
}

function weekLabel(date: string, today: string): string {
  const days = weekDays(date);
  if (days.includes(today)) return "This week";
  if (days.includes(addDays(today, -7))) return "Last week";
  return `${formatDay(days[0], today)} – ${formatDay(days[6], today)}`;
}

function SyncNote() {
  const { status, pending, problem } = useNutrition();
  if (status !== "ready" || !problem || problem === "locked") return null;
  const message =
    problem === "rejected"
      ? "The server refused a change, so it was undone."
      : problem === "setup"
        ? "The database tables for this screen are missing, so nothing is syncing."
        : pending > 0
          ? "Saved on this phone. It will sync when the connection is back."
          : "Couldn’t refresh. This is the last copy on this phone.";
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {message}
    </p>
  );
}

function Stepper({
  label,
  unit,
  canGoBack,
  canGoForward,
  onStep,
}: {
  label: string;
  unit: string;
  canGoBack: boolean;
  canGoForward: boolean;
  onStep: (direction: -1 | 1) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Button
        type="button"
        variant="ghost"
        size="icon-touch"
        aria-label={`Previous ${unit}`}
        disabled={!canGoBack}
        onClick={() => onStep(-1)}
      >
        <ChevronLeft />
      </Button>
      <h2 aria-live="polite" className="font-heading text-base font-semibold tracking-tight">
        {label}
      </h2>
      <Button
        type="button"
        variant="ghost"
        size="icon-touch"
        aria-label={`Next ${unit}`}
        disabled={!canGoForward}
        onClick={() => onStep(1)}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

function DayPanel({
  foods,
  target,
  onEdit,
  onTarget,
}: {
  foods: FoodEntry[];
  target: number | null;
  onEdit: (food: FoodEntry) => void;
  onTarget: () => void;
}) {
  const total = totalCalories(foods);
  return (
    <>
      <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card/80 p-4 shadow-sm">
        <p className="flex items-baseline gap-2">
          <span
            data-testid="day-total"
            className="font-heading text-4xl font-bold tracking-tight tabular-nums"
          >
            {formatCalories(total)}
          </span>
          <span className="text-sm text-muted-foreground">
            {target === null ? "cal" : `of ${formatCalories(target)} cal`}
          </span>
        </p>
        {target !== null ? (
          <Progress value={Math.min(100, (total / target) * 100)} aria-label="Calories against target" />
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {target === null
              ? "No target set"
              : total > target
                ? `${formatCalories(total - target)} over`
                : `${formatCalories(target - total)} left`}
          </p>
          <Button type="button" variant="outline" size="touch" onClick={onTarget}>
            {target === null ? "Set a target" : "Change target"}
          </Button>
        </div>
      </div>

      {foods.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/30 py-8">
          <EmptyHeader>
            <EmptyTitle className="text-base">Nothing logged</EmptyTitle>
            <EmptyDescription>Tap + to add food by text, photo or calories.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/50">
          {foods.map((food, index) => {
            const details = [loggedTime(food), food.portion].filter(Boolean).join(" · ");
            return (
              <div key={food.id}>
                {index > 0 ? <Separator /> : null}
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto min-h-14 w-full justify-between gap-3 rounded-none px-3.5 py-3 text-left whitespace-normal"
                  aria-label={`Edit ${food.name}, ${formatCalories(food.calories)} calories`}
                  onClick={() => onEdit(food)}
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-heading text-base font-semibold tracking-tight">
                      {food.name}
                    </span>
                    {details ? (
                      <span className="text-xs text-muted-foreground">{details}</span>
                    ) : null}
                  </span>
                  <span className="text-base font-semibold tabular-nums">
                    {formatCalories(food.calories)}
                  </span>
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function WeekPanel({
  foods,
  target,
  date,
  today,
  onDay,
}: {
  foods: FoodEntry[];
  target: number | null;
  date: string;
  today: string;
  onDay: (date: string) => void;
}) {
  const week = summarizeWeek(foods, date);
  const scale = Math.max(target ?? 0, ...week.days.map((day) => day.calories)) * 1.05 || 1;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border/70 bg-card/80 p-4 shadow-sm">
        <Stat
          value={week.average === null ? "–" : formatCalories(week.average)}
          label={
            week.loggedDays === 0
              ? "Daily average"
              : `Average over ${week.loggedDays} logged ${week.loggedDays === 1 ? "day" : "days"}`
          }
        />
        <Stat value={formatCalories(week.total)} label="Week total, cal" />
      </div>
      <div className="flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/50">
        {week.days.map((day, index) => {
          const future = day.date > today;
          const name = formatDay(day.date, today);
          return (
            <div key={day.date}>
              {index > 0 ? <Separator /> : null}
              <Button
                type="button"
                variant="ghost"
                className="h-12 w-full gap-3 rounded-none px-3.5 text-sm"
                disabled={future}
                aria-label={
                  day.logged
                    ? `Open ${name}, ${formatCalories(day.calories)} calories`
                    : `Open ${name}, nothing logged`
                }
                onClick={() => onDay(day.date)}
              >
                <span className="w-22 shrink-0 text-left">{name}</span>
                <span className="relative h-2.5 flex-1">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full bg-lime"
                    style={{ width: `${(day.calories / scale) * 100}%` }}
                  />
                  {target !== null ? (
                    <span
                      className="absolute -inset-y-1 w-0.5 rounded-full bg-foreground/50"
                      style={{ left: `${(target / scale) * 100}%` }}
                    />
                  ) : null}
                </span>
                <span
                  className={cn(
                    "w-12 shrink-0 text-right tabular-nums",
                    !day.logged && "text-muted-foreground",
                  )}
                >
                  {day.logged ? formatCalories(day.calories) : "–"}
                </span>
              </Button>
            </div>
          );
        })}
      </div>
      {target !== null ? (
        <p className="text-sm text-muted-foreground">
          The line marks your target of {formatCalories(target)} cal.
        </p>
      ) : null}
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="font-heading text-2xl font-bold tracking-tight tabular-nums">{value}</span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  );
}

function EditFood({
  food,
  earliest,
  today,
  onSave,
  onDelete,
}: {
  food: FoodEntry;
  earliest: string;
  today: string;
  onSave: (food: FoodEntry) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState<FoodDraft>({
    key: food.id,
    name: food.name,
    portion: food.portion ?? "",
    calories: String(food.calories),
  });
  const [date, setDate] = useState(food.date);
  const dateValid = isDate(date) && date >= earliest && date <= today;
  return (
    <>
      <FoodFields draft={draft} onChange={setDraft} />
      <Field>
        <FieldLabel htmlFor="food-date">Date</FieldLabel>
        <Input
          id="food-date"
          type="date"
          className="h-11 text-base"
          value={date}
          min={earliest}
          max={today}
          onChange={(event) => setDate(event.target.value)}
        />
      </Field>
      <Button
        type="button"
        size="touch"
        disabled={!draftValid(draft) || !dateValid}
        onClick={() => onSave({ ...food, ...draftValues(draft), date })}
      >
        Save changes
      </Button>
      <Button type="button" variant="destructive" size="touch" onClick={onDelete}>
        Delete food
      </Button>
    </>
  );
}

function TargetForm({
  target,
  onSave,
}: {
  target: number | null;
  onSave: (target: number | null) => void;
}) {
  const [raw, setRaw] = useState(target === null ? "" : String(target));
  const parsed = parseWholeNumber(raw, 1, MAX_TARGET);
  const invalid = raw.trim() !== "" && parsed === null;
  return (
    <>
      <Field data-invalid={invalid || undefined}>
        <FieldLabel htmlFor="calorie-target">Calories a day</FieldLabel>
        <Input
          id="calorie-target"
          className="h-11 text-base tabular-nums"
          inputMode="numeric"
          autoComplete="off"
          value={raw}
          aria-invalid={invalid || undefined}
          onChange={(event) => setRaw(event.target.value)}
        />
        {invalid ? (
          <FieldError>Use a whole number up to {formatCalories(MAX_TARGET)}.</FieldError>
        ) : (
          <FieldDescription>Optional. The app doesn’t suggest a number.</FieldDescription>
        )}
      </Field>
      <Button
        type="button"
        size="touch"
        disabled={parsed === null}
        onClick={() => parsed !== null && onSave(parsed)}
      >
        Save target
      </Button>
      {target !== null ? (
        <Button type="button" variant="ghost" size="touch" onClick={() => onSave(null)}>
          Remove target
        </Button>
      ) : null}
    </>
  );
}
