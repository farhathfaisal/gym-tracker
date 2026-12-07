"use client";

import { Reorder } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type UIEvent } from "react";
import { AppSheet } from "@/components/app-sheet";
import { WeightChart } from "@/components/chart";
import { ExercisePicker } from "@/components/exercise-picker";
import { ExerciseRow } from "@/components/exercise-row";
import { ChevronDown, ChevronLeft, PlusIcon } from "@/components/icons";
import { useGym } from "@/components/providers";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  COMMON_SXR,
  displaySxr,
  FOCUSES,
  formatDay,
  formatLongDate,
  melbourneToday,
  progressOf,
  sortEntries,
  weightSeries,
} from "@/lib/domain";
import { haptic } from "@/lib/haptics";

export function DayScreen({ id }: { id: string }) {
  const gym = useGym();
  const router = useRouter();
  const day = gym.days.find((item) => item.id === id);
  const today = melbourneToday();
  const [settings, setSettings] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [adding, setAdding] = useState(false);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [sxrEntry, setSxrEntry] = useState<string | null>(null);
  const [customSxr, setCustomSxr] = useState("");
  const [historyId, setHistoryId] = useState<string | null>(null);
  const storedIds = day ? sortEntries(day.entries).map((entry) => entry.id) : [];
  const storedKey = storedIds.join("|");
  const [override, setOverride] = useState<string[] | null>(null);
  const [dragging, setDragging] = useState(false);
  const order = override ?? storedIds;
  const orderRef = useRef(storedIds);
  const undoId = gym.undo?.entryId ?? null;
  const undoName = gym.undo?.name;

  useEffect(() => {
    if (!override) orderRef.current = storedKey ? storedKey.split("|") : [];
  }, [override, storedKey]);

  useEffect(() => {
    if (!override) return;
    if (override.join("|") === storedKey) setOverride(null);
  }, [override, storedKey]);

  useEffect(() => {
    if (!undoId || !undoName) return;
    toast(`Removed ${undoName}`, {
      duration: 8000,
      action: {
        label: "Undo",
        onAction: () => gym.api.undoDelete(),
      },
    });
  }, [undoId, undoName, gym.api]);

  function onScroll(event: UIEvent<HTMLElement>) {
    const amount = Math.max(0, Math.min(1, event.currentTarget.scrollTop / 36));
    event.currentTarget.parentElement?.style.setProperty("--collapse", String(amount));
  }

  if (gym.status === "loading" && !day) {
    return (
      <div className="screen">
        <div className="boot flex flex-col items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
    );
  }

  if (!day) {
    return (
      <div className="screen">
        <div className="scroller home">
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="-ml-2 h-10 w-fit gap-1 px-2"
            onClick={() => router.push("/")}
          >
            <ChevronLeft />
            Workouts
          </Button>
          <Empty className="border-0">
            <EmptyHeader>
              <EmptyTitle>Workout missing</EmptyTitle>
              <EmptyDescription>This workout isn’t on this phone.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </div>
      </div>
    );
  }

  const progress = progressOf(day);
  const sxrTarget = day.entries.find((entry) => entry.id === sxrEntry) ?? null;
  const historyEntry = day.entries.find((entry) => entry.id === historyId) ?? null;
  const history = historyEntry?.exerciseId
    ? weightSeries(gym.days, historyEntry.exerciseId)
    : [];
  const focusName = day.focus ?? "Workout";
  const editing = day.entries.find((entry) => entry.id === editingId) ?? null;
  const progressValue =
    progress.total === 0 ? 0 : Math.round((progress.done / progress.total) * 100);

  function finishDrag() {
    const ids = orderRef.current.slice();
    setDragging(false);
    if (ids.length > 0) gym.api.reorder(day!.id, ids);
  }

  function closeAdd() {
    setAdding(false);
  }

  return (
    <div className="screen">
      <div
        className={dragging ? "scroller home with-fab is-dragging" : "scroller home with-fab"}
        onScroll={onScroll}
      >
        <div className="flex flex-col gap-3 pb-2">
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
          <h1 className="font-heading text-3xl font-bold tracking-tight">{focusName}</h1>
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="h-auto w-fit justify-start gap-1 px-0 text-muted-foreground hover:bg-transparent"
            onClick={() => setSettings(true)}
          >
            {formatLongDate(day.date)}
            <ChevronDown />
          </Button>
          <Progress value={progressValue} className="items-center" aria-label="Session progress">
            <ProgressLabel>
              {progress.total === 0
                ? "No exercises yet"
                : progress.done === progress.total
                  ? "All done"
                  : `${progress.done} of ${progress.total}`}
            </ProgressLabel>
            {progress.total > 0 ? <ProgressValue /> : null}
          </Progress>
        </div>
        <Reorder.Group
          as="div"
          axis="y"
          values={order}
          onReorder={(next) => {
            orderRef.current = next;
            setOverride(next);
          }}
          className="mt-4 flex flex-col gap-3"
        >
          {order.map((entryId) => {
            const entry = day.entries.find((item) => item.id === entryId);
            if (!entry) return null;
            return (
              <ExerciseRow
                key={entry.id}
                entry={entry}
                api={gym.api}
                onSxr={() => {
                  setSxrEntry(entry.id);
                  setCustomSxr(entry.sxr ?? "");
                }}
                onHistory={() => setHistoryId(entry.id)}
                onEdit={() => {
                  setConfirmRemove(false);
                  setEditingId(entry.id);
                }}
                onDragStart={() => setDragging(true)}
                onDragEnd={finishDrag}
              />
            );
          })}
        </Reorder.Group>
        {day.entries.length === 0 ? (
          <Empty className="mt-6 border-0 px-0">
            <EmptyHeader>
              <EmptyTitle>No exercises yet</EmptyTitle>
              <EmptyDescription>Add the first exercise for this session.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : null}
      </div>
      <button
        type="button"
        className="fab"
        aria-label="Add exercise"
        data-testid="add-exercise"
        onClick={() => setAdding(true)}
      >
        <PlusIcon />
      </button>

      <AppSheet
        open={settings && !confirmDelete}
        title="Session"
        onClose={() => {
          setSettings(false);
          setConfirmDelete(false);
        }}
      >
        <Field>
          <FieldLabel htmlFor="session-date">Date</FieldLabel>
          <Input
            id="session-date"
            type="date"
            className="h-11 text-base"
            value={day.date}
            onChange={(event) => gym.api.updateDay(day.id, { date: event.target.value })}
          />
        </Field>
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">Focus</p>
          <ToggleGroup
            value={day.focus ? [day.focus] : []}
            deselectable={false}
            spacing={2}
            className="flex w-full flex-wrap"
            aria-label="Focus"
            onValueChange={(value) => {
              const next = value[0];
              if (next) gym.api.updateDay(day.id, { focus: next });
            }}
          >
            {FOCUSES.map((name) => (
              <ToggleGroupItem
                key={name}
                value={name}
                className="h-10 min-w-16 px-3 text-sm"
              >
                {name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <Separator />
        <Button
          type="button"
          variant="destructive"
          size="lg"
          className="h-11 w-full"
          onClick={() => setConfirmDelete(true)}
        >
          Delete workout
        </Button>
      </AppSheet>

      <AlertDialog
        open={confirmDelete}
        onOpenChange={(open) => {
          if (!open) setConfirmDelete(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this workout?</AlertDialogTitle>
            <AlertDialogDescription>
              Delete this workout and its exercises? This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                gym.api.deleteDay(day.id);
                router.push("/");
              }}
            >
              Delete workout
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AppSheet
        open={editing != null && !confirmRemove}
        title={editing?.name ?? "Exercise"}
        onClose={() => {
          setEditingId(null);
          setConfirmRemove(false);
        }}
      >
        {editing ? (
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="h-11 w-full justify-start"
              onClick={() => {
                setHistoryId(editing.id);
                setEditingId(null);
              }}
            >
              Exercise info
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="h-11 w-full justify-start"
              onClick={() => {
                setReplacingId(editing.id);
                setEditingId(null);
              }}
            >
              Replace exercise
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="lg"
              className="h-11 w-full justify-start"
              onClick={() => setConfirmRemove(true)}
            >
              Remove from workout
            </Button>
          </div>
        ) : null}
      </AppSheet>

      <AlertDialog
        open={confirmRemove && editing != null}
        onOpenChange={(open) => {
          if (!open) setConfirmRemove(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove exercise?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove {editing?.name} from this workout?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!editing) return;
                gym.api.deleteEntry(editing.id);
                haptic("warn");
                setEditingId(null);
                setConfirmRemove(false);
              }}
            >
              Remove exercise
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AppSheet
        open={replacingId != null}
        title="Replace exercise"
        onClose={() => setReplacingId(null)}
      >
        <ExercisePicker
          exercises={gym.exercises}
          dayFocus={day.focus}
          onChoose={(exercise) => {
            if (!replacingId) return;
            gym.api.replaceEntry(replacingId, exercise);
            haptic("select");
            setReplacingId(null);
          }}
          onCreate={(name, focus) => {
            if (!replacingId) return;
            const created = gym.api.createExercise(name, focus);
            if (created) gym.api.replaceEntry(replacingId, created);
            haptic("select");
            setReplacingId(null);
          }}
        />
      </AppSheet>

      <AppSheet open={adding} title="Add exercise" onClose={closeAdd}>
        <ExercisePicker
          exercises={gym.exercises}
          dayFocus={day.focus}
          onChoose={(exercise) => {
            gym.api.addEntry(day.id, exercise);
            haptic("select");
            closeAdd();
          }}
          onCreate={(name, focus) => {
            gym.api.createExerciseAndAdd(day.id, name, focus);
            haptic("select");
            closeAdd();
          }}
        />
      </AppSheet>

      <AppSheet
        open={sxrTarget != null}
        title="Sets × reps"
        onClose={() => setSxrEntry(null)}
      >
        <div className="flex flex-col gap-1">
          {COMMON_SXR.map((value) => (
            <Button
              key={value}
              type="button"
              variant={sxrTarget?.sxr === value ? "secondary" : "ghost"}
              size="lg"
              className="h-12 w-full justify-between px-3 text-base"
              onClick={() => {
                if (!sxrTarget) return;
                gym.api.setSxr(sxrTarget.id, value);
                haptic("select");
                setSxrEntry(null);
              }}
            >
              <span>{displaySxr(value)}</span>
              {sxrTarget?.sxr === value ? <span aria-hidden="true">✓</span> : null}
            </Button>
          ))}
        </div>
        <Field>
          <FieldLabel htmlFor="custom-sxr">Custom</FieldLabel>
          <Input
            id="custom-sxr"
            className="h-11 text-base"
            value={customSxr}
            placeholder="3 x 8-10"
            onChange={(event) => setCustomSxr(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && sxrTarget) {
                gym.api.setSxr(sxrTarget.id, customSxr.trim() || null);
                setSxrEntry(null);
              }
            }}
          />
        </Field>
        <Button
          type="button"
          size="lg"
          className="h-11 w-full"
          onClick={() => {
            if (!sxrTarget) return;
            gym.api.setSxr(sxrTarget.id, customSxr.trim() || null);
            setSxrEntry(null);
          }}
        >
          Use custom
        </Button>
      </AppSheet>

      <AppSheet
        open={historyEntry != null}
        title={historyEntry?.name ?? "History"}
        onClose={() => setHistoryId(null)}
      >
        <WeightChart points={history} today={today} />
        {history.length > 0 ? (
          <div className="flex flex-col gap-1">
            {[...history].reverse().slice(0, 12).map((point) => (
              <div
                key={point.date}
                className="flex items-center justify-between gap-3 py-2 text-sm"
              >
                <span className="font-medium">{formatDay(point.date, today)}</span>
                <span className="text-muted-foreground tabular-nums">
                  {point.weight} kg{point.sxr ? ` · ${displaySxr(point.sxr)}` : ""}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </AppSheet>
    </div>
  );
}
