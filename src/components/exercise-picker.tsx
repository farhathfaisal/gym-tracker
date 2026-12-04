"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { FOCUSES, type Exercise } from "@/lib/domain";

export function ExercisePicker({
  exercises,
  dayFocus,
  onChoose,
  onCreate,
}: {
  exercises: Exercise[];
  dayFocus: string | null;
  onChoose: (exercise: Exercise) => void;
  onCreate: (name: string, focus: string | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState(() =>
    dayFocus && (FOCUSES as readonly string[]).includes(dayFocus) ? dayFocus : "All",
  );
  const needle = query.trim().toLowerCase();
  const muscleOrder = [
    ...(dayFocus && (FOCUSES as readonly string[]).includes(dayFocus) ? [dayFocus] : []),
    ...FOCUSES.filter((name) => name !== dayFocus),
  ];
  const matches = [...exercises]
    .filter((exercise) => {
      if (needle && !exercise.name.toLowerCase().includes(needle)) return false;
      if (muscle !== "All" && exercise.focus !== muscle) return false;
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const sections =
    muscle === "All"
      ? [
          ...muscleOrder.map((name) => ({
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
  const exact = exercises.some((exercise) => exercise.name.toLowerCase() === needle);
  const createFocus = muscle === "All" ? dayFocus : muscle;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <Input
          className="h-11 text-base"
          placeholder="Search or create"
          value={query}
          autoFocus
          data-testid="exercise-search"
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
          {["All", ...muscleOrder].map((name) => (
            <ToggleGroupItem key={name} value={name} className="h-9 gap-1.5 px-3 text-sm">
              {name === "All" ? null : <span className="dot" data-focus={name} />}
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {sections.map((section, index) => (
        <div key={section.name} className="flex flex-col gap-2">
          {muscle === "All" ? (
            <>
              {index > 0 ? <Separator /> : null}
              <p className="text-xs font-medium text-muted-foreground">{section.name}</p>
            </>
          ) : null}
          <div className="flex flex-col gap-1">
            {section.exercises.map((exercise) => (
              <Button
                key={exercise.id}
                type="button"
                variant="ghost"
                size="lg"
                className="h-auto min-h-12 w-full justify-between gap-3 px-3 py-3 text-left"
                onClick={() => onChoose(exercise)}
              >
                <span className="font-heading text-base font-semibold tracking-tight">
                  {exercise.name}
                </span>
                {muscle === "All" && exercise.focus ? (
                  <Badge variant="secondary">{exercise.focus}</Badge>
                ) : null}
              </Button>
            ))}
          </div>
        </div>
      ))}

      {matches.length === 0 && !needle ? (
        <Empty className="border-0 px-0 py-4">
          <EmptyHeader>
            <EmptyTitle>No exercises</EmptyTitle>
            <EmptyDescription>
              {muscle === "All"
                ? "No exercises yet."
                : `No ${muscle.toLowerCase()} exercises yet.`}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}

      {needle && !exact ? (
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="h-12 w-full justify-start px-3 text-base"
          onClick={() => onCreate(query.trim(), createFocus)}
        >
          Create “{query.trim()}”
        </Button>
      ) : null}
    </div>
  );
}
