"use client";

import { useRouter } from "next/navigation";
import { useState, type UIEvent } from "react";
import { AppSheet } from "@/components/app-sheet";
import { ChevronLeft, PlusIcon } from "@/components/icons";
import { useGym } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { FOCUSES, type Exercise } from "@/lib/domain";
import { haptic } from "@/lib/haptics";

export function ExerciseLibraryScreen({ embedded = false }: { embedded?: boolean }) {
  const gym = useGym();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState("All");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const needle = query.trim().toLowerCase();
  const matches = [...gym.exercises]
    .filter((exercise) => {
      if (needle && !exercise.name.toLowerCase().includes(needle)) return false;
      if (muscle !== "All" && exercise.focus !== muscle) return false;
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const sections =
    muscle === "All"
      ? [
          ...FOCUSES.map((name) => ({
            name,
            exercises: matches.filter((exercise) => exercise.focus === name),
          })),
          {
            name: "Other",
            exercises: matches.filter(
              (exercise) =>
                !exercise.focus || !(FOCUSES as readonly string[]).includes(exercise.focus),
            ),
          },
        ].filter((section) => section.exercises.length > 0)
      : [{ name: muscle, exercises: matches }];
  const editing = gym.exercises.find((exercise) => exercise.id === editingId) ?? null;

  function onScroll(event: UIEvent<HTMLElement>) {
    const amount = Math.max(0, Math.min(1, event.currentTarget.scrollTop / 36));
    event.currentTarget.parentElement?.style.setProperty("--collapse", String(amount));
  }

  return (
    <div className="screen">
      <header className="nav">
        {embedded ? (
          <span className="w-20" />
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="h-10 gap-1 px-2"
            onClick={() => router.push("/")}
          >
            <ChevronLeft />
            <strong>Workouts</strong>
          </Button>
        )}
        <div className="nav-title">Exercises</div>
        <span className="w-20" />
      </header>
      <div className="scroller with-fab" onScroll={onScroll}>
        <div className="flex flex-col gap-3 pb-2">
          <h1 className="font-heading text-3xl font-bold tracking-tight">Exercises</h1>
          <p className="text-sm text-muted-foreground">
            Names and muscle groups used across your workouts.
          </p>
          <Input
            className="h-11 text-base"
            placeholder="Search exercises"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <ToggleGroup
            value={[muscle]}
            deselectable={false}
            spacing={2}
            className="flex w-full flex-wrap"
            aria-label="Muscle group"
            onValueChange={(value) => {
              const next = value[0];
              if (next) setMuscle(next);
            }}
          >
            {["All", ...FOCUSES].map((name) => (
              <ToggleGroupItem key={name} value={name} className="h-9 gap-1.5 px-3 text-sm">
                {name === "All" ? null : <span className="dot" data-focus={name} />}
                {name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="mt-4 flex flex-col gap-4">
          {sections.map((section, index) => (
            <div key={section.name} className="flex flex-col gap-2">
              {muscle === "All" ? (
                <>
                  {index > 0 ? <Separator /> : null}
                  <p className="text-xs font-medium text-muted-foreground">{section.name}</p>
                </>
              ) : null}
              <div className="flex flex-col gap-2">
                {section.exercises.map((exercise) => (
                  <Button
                    key={exercise.id}
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="h-auto min-h-14 w-full justify-start gap-3 px-3 py-3 text-left"
                    onClick={() => setEditingId(exercise.id)}
                  >
                    <span className="dot shrink-0" data-focus={exercise.focus ?? ""} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="font-heading text-base font-semibold tracking-tight">
                        {exercise.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {usageLabel(gym.days, exercise.id)}
                      </span>
                    </span>
                    {exercise.focus ? <Badge variant="outline">{exercise.focus}</Badge> : null}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {matches.length === 0 ? (
          <Empty className="mt-6 border-0 px-0">
            <EmptyHeader>
              <EmptyTitle>No exercises</EmptyTitle>
              <EmptyDescription>No exercises in this group.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : null}
      </div>
      <button
        type="button"
        className="fab"
        aria-label="New exercise"
        onClick={() => setCreating(true)}
      >
        <PlusIcon />
      </button>
      <AppSheet
        open={editing != null}
        title={editing?.name ?? "Exercise"}
        onClose={() => setEditingId(null)}
      >
        {editing ? (
          <ExerciseDetails
            key={editing.id}
            exercise={editing}
            usage={usageLabel(gym.days, editing.id)}
            onName={(name) => gym.api.updateExercise(editing.id, { name })}
            onFocus={(focus) => {
              gym.api.updateExercise(editing.id, { focus });
              haptic("select");
            }}
          />
        ) : null}
      </AppSheet>
      <AppSheet open={creating} title="New exercise" onClose={() => setCreating(false)}>
        <NewExercise
          initialFocus={muscle === "All" ? "Chest" : muscle}
          onCreate={(name, focus) => {
            const created = gym.api.createExercise(name, focus);
            haptic("select");
            setCreating(false);
            if (created) setEditingId(created.id);
          }}
        />
      </AppSheet>
    </div>
  );
}

function usageLabel(days: { entries: { exerciseId: string | null }[] }[], exerciseId: string) {
  const count = days.filter((day) => day.entries.some((entry) => entry.exerciseId === exerciseId)).length;
  if (count === 0) return "Not used yet";
  if (count === 1) return "1 workout";
  return `${count} workouts`;
}

function ExerciseDetails({
  exercise,
  usage,
  onName,
  onFocus,
}: {
  exercise: Exercise;
  usage: string;
  onName: (name: string) => void;
  onFocus: (focus: string) => void;
}) {
  const [name, setName] = useState(exercise.name);
  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor="library-name">Name</FieldLabel>
        <Input
          id="library-name"
          className="h-11 text-base font-heading"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => onName(name)}
        />
      </Field>
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">Muscle group</p>
        <ToggleGroup
          value={exercise.focus ? [exercise.focus] : []}
          deselectable={false}
          spacing={2}
          className="flex w-full flex-wrap"
          aria-label="Muscle group"
          onValueChange={(value) => {
            const next = value[0];
            if (next) onFocus(next);
          }}
        >
          {FOCUSES.map((focus) => (
            <ToggleGroupItem key={focus} value={focus} className="h-10 gap-1.5 px-3 text-sm">
              <span className="dot" data-focus={focus} />
              {focus}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <FieldDescription>
        {usage}. A change here shows up in every workout that uses it.
      </FieldDescription>
    </div>
  );
}

function NewExercise({
  initialFocus,
  onCreate,
}: {
  initialFocus: string;
  onCreate: (name: string, focus: string) => void;
}) {
  const [name, setName] = useState("");
  const [focus, setFocus] = useState(initialFocus);
  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor="new-exercise-name">Name</FieldLabel>
        <Input
          id="new-exercise-name"
          className="h-11 text-base font-heading"
          value={name}
          autoFocus
          placeholder="DB Shoulder Press"
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">Muscle group</p>
        <ToggleGroup
          value={[focus]}
          deselectable={false}
          spacing={2}
          className="flex w-full flex-wrap"
          aria-label="Muscle group"
          onValueChange={(value) => {
            const next = value[0];
            if (next) setFocus(next);
          }}
        >
          {FOCUSES.map((item) => (
            <ToggleGroupItem key={item} value={item} className="h-10 gap-1.5 px-3 text-sm">
              <span className="dot" data-focus={item} />
              {item}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <Button
        type="button"
        size="lg"
        className="h-11 w-full"
        disabled={!name.trim()}
        onClick={() => onCreate(name.trim(), focus)}
      >
        Save exercise
      </Button>
    </div>
  );
}
