"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type UIEvent } from "react";
import { AppSheet } from "@/components/app-sheet";
import { FoodIcon, PlusIcon, RepeatIcon } from "@/components/icons";
import { useGym } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { FOCUSES, formatDay, melbourneToday, progressOf, sortDays, todayDay } from "@/lib/domain";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

export function HomeScreen() {
  const gym = useGym();
  const router = useRouter();
  const today = melbourneToday();
  const [focus, setFocus] = useState<string>("All");
  const [creating, setCreating] = useState(false);
  const [newDate, setNewDate] = useState(today);
  const [newFocus, setNewFocus] = useState<string | null>(null);
  const hero = todayDay(gym.days, today);
  const showHero = Boolean(hero && (focus === "All" || hero.focus === focus));
  const rows = sortDays(gym.days).filter((day) => {
    if (showHero && hero && day.id === hero.id) return false;
    if (focus !== "All" && day.focus !== focus) return false;
    return true;
  });

  function onScroll(event: UIEvent<HTMLElement>) {
    const amount = Math.max(0, Math.min(1, event.currentTarget.scrollTop / 36));
    event.currentTarget.parentElement?.style.setProperty("--collapse", String(amount));
  }

  function repeat(id: string) {
    const day = gym.api.repeatDay(id);
    if (!day) return;
    haptic("select");
    router.push(`/day/${day.id}`);
  }

  return (
    <div className="screen">
      <div className="scroller home with-fab flex flex-col gap-5" onScroll={onScroll}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-heading text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
              Gym
            </h1>
            <p className="text-sm text-muted-foreground">Your workout log</p>
          </div>
          <Button variant="outline" size="touch" render={<Link href="/calories" />}>
            <FoodIcon />
            Calories
          </Button>
        </div>

        <ToggleGroup
          value={[focus]}
          onValueChange={(next) => {
            if (next[0]) setFocus(next[0]);
          }}
          deselectable={false}
          variant="outline"
          size="lg"
          spacing={2}
          aria-label="Focus"
          className="flex w-full flex-wrap justify-start gap-2"
        >
          {["All", ...FOCUSES].map((name) => (
            <ToggleGroupItem
              key={name}
              value={name}
              className={cn(
                "h-11 rounded-full px-4 text-sm",
                "data-[pressed]:border-transparent data-[pressed]:bg-accent data-[pressed]:text-accent-foreground",
              )}
            >
              {name !== "All" ? <span className="dot" data-focus={name} /> : null}
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {gym.status === "loading" && gym.days.length === 0 ? (
          <div className="flex flex-col gap-3 py-6">
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : null}

        {gym.status === "error" && gym.days.length === 0 ? (
          <Empty className="border border-dashed border-border/80 bg-card/40 py-10">
            <EmptyHeader>
              <EmptyTitle>Couldn’t load workouts</EmptyTitle>
              <EmptyDescription>{gym.error}</EmptyDescription>
            </EmptyHeader>
            <Button className="h-11 px-5" onClick={() => void gym.api.load()}>
              Try again
            </Button>
          </Empty>
        ) : null}

        {showHero && hero ? (
          <Link
            href={`/day/${hero.id}`}
            className={cn(
              "relative flex items-center gap-4 overflow-hidden rounded-2xl border border-border/70 bg-card/80 p-4 shadow-sm",
              "transition-transform active:scale-[0.99]",
            )}
            data-focus={hero.focus ?? ""}
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-40"
              style={{
                background: `radial-gradient(420px 180px at 0% 0%, color-mix(in oklch, var(--lime) 35%, transparent), transparent 70%)`,
              }}
            />
            <div className="relative flex min-w-0 flex-1 flex-col gap-2">
              <Badge variant="secondary" className="w-fit">
                Today
              </Badge>
              <div className="flex items-center gap-2 font-heading text-2xl font-semibold tracking-tight">
                <span className="dot" data-focus={hero.focus ?? ""} />
                {hero.focus ?? "Workout"}
              </div>
              <div className="flex flex-col gap-1.5">
                <div className="text-sm text-muted-foreground">{formatProgress(hero)}</div>
                <Progress
                  value={progressPercent(hero)}
                  aria-label="Today's progress"
                  className="w-full max-w-[12rem]"
                />
              </div>
            </div>
            <ProgressRing done={progressOf(hero).done} total={progressOf(hero).total} />
          </Link>
        ) : focus === "All" && gym.status === "ready" ? (
          <Empty className="items-start border border-dashed border-border/70 bg-card/30 py-8 text-left">
            <EmptyHeader className="items-start text-left">
              <EmptyTitle className="text-base">Nothing logged today</EmptyTitle>
              <EmptyDescription className="text-left">
                Repeat a past session. It copies the weights, unticked, onto today.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : null}

        {rows.length > 0 ? (
          <div className="flex flex-col rounded-2xl border border-border/60 bg-card/50">
            {rows.map((day, index) => {
              const progress = progressOf(day);
              const complete = progress.total > 0 && progress.done === progress.total;
              return (
                <div key={day.id}>
                  {index > 0 ? <Separator /> : null}
                  <div
                    className="flex cursor-pointer items-center gap-3 px-3.5 py-3.5 transition-colors hover:bg-muted/40 active:bg-muted/60"
                    role="link"
                    tabIndex={0}
                    onClick={() => router.push(`/day/${day.id}`)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") router.push(`/day/${day.id}`);
                    }}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-center gap-2 font-heading text-base font-semibold tracking-tight">
                        <span className="dot" data-focus={day.focus ?? ""} />
                        <span className="truncate">{day.focus ?? "Workout"}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{formatDay(day.date, today)}</span>
                        <Badge
                          variant={complete ? "default" : "outline"}
                          className={cn(
                            "h-5 tabular-nums",
                            complete && "bg-lime text-primary",
                          )}
                        >
                          {progress.done}/{progress.total}
                        </Badge>
                      </div>
                      <Progress
                        value={progress.total === 0 ? 0 : (progress.done / progress.total) * 100}
                        aria-label={`${day.focus ?? "Workout"} progress`}
                        className="w-full max-w-[10rem]"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-lg"
                      className="size-11 shrink-0 text-muted-foreground hover:text-foreground"
                      aria-label={`Repeat ${day.focus ?? "workout"} from ${formatDay(day.date, today)}`}
                      data-testid="repeat"
                      onClick={(event) => {
                        event.stopPropagation();
                        repeat(day.id);
                      }}
                    >
                      <RepeatIcon />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {gym.status === "ready" && rows.length === 0 && !showHero ? (
          <Empty className="border border-dashed border-border/70 py-8">
            <EmptyHeader>
              <EmptyTitle>No sessions for {focus}</EmptyTitle>
              <EmptyDescription>Pick another focus or start a new workout.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : null}
      </div>

      <Button
        type="button"
        className="fab size-14 rounded-full p-0 shadow-lg"
        aria-label="New workout"
        onClick={() => {
          setNewDate(melbourneToday());
          setNewFocus(null);
          setCreating(true);
        }}
      >
        <PlusIcon />
      </Button>

      <AppSheet open={creating} title="New workout" onClose={() => setCreating(false)}>
        <Field>
          <FieldLabel htmlFor="new-workout-date">Date</FieldLabel>
          <Input
            id="new-workout-date"
            type="date"
            className="h-11 text-base"
            value={newDate}
            onChange={(event) => setNewDate(event.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel>Focus</FieldLabel>
          <ToggleGroup
            value={newFocus ? [newFocus] : []}
            onValueChange={(next) => setNewFocus(next[0] ?? null)}
            deselectable={false}
            variant="outline"
            size="lg"
            spacing={2}
            aria-label="Workout focus"
            className="flex w-full flex-wrap justify-start gap-2"
          >
            {FOCUSES.map((name) => (
              <ToggleGroupItem
                key={name}
                value={name}
                className={cn(
                  "h-11 rounded-full px-4 text-sm",
                  "data-[pressed]:border-transparent data-[pressed]:bg-accent data-[pressed]:text-accent-foreground",
                )}
              >
                <span className="dot" data-focus={name} />
                {name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Field>

        <Button
          type="button"
          className="h-11 w-full"
          disabled={!newFocus || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)}
          onClick={() => {
            if (!newFocus) return;
            const day = gym.api.createDay(newDate, newFocus);
            if (!day) return;
            haptic("select");
            setCreating(false);
            router.push(`/day/${day.id}`);
          }}
        >
          Start workout
        </Button>
      </AppSheet>
    </div>
  );
}

function formatProgress(day: { entries: { done: boolean }[] }) {
  const progress = progressOf(day as Parameters<typeof progressOf>[0]);
  if (progress.total === 0) return "No exercises";
  if (progress.done === progress.total) return "Done";
  return `${progress.done} of ${progress.total}`;
}

function progressPercent(day: { entries: { done: boolean }[] }) {
  const progress = progressOf(day as Parameters<typeof progressOf>[0]);
  if (progress.total === 0) return 0;
  return (progress.done / progress.total) * 100;
}

function ProgressRing({ done, total }: { done: number; total: number }) {
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const ratio = total === 0 ? 0 : done / total;
  return (
    <svg className="progress-ring relative shrink-0" viewBox="0 0 64 64" aria-hidden="true">
      <circle className="track" cx="32" cy="32" r={radius} />
      <circle
        className="value"
        cx="32"
        cy="32"
        r={radius}
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - ratio)}
      />
      <text x="32" y="36" textAnchor="middle">
        {done}/{total}
      </text>
    </svg>
  );
}
