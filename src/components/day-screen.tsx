"use client";

import { Reorder } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type UIEvent } from "react";
import { WeightChart } from "@/components/chart";
import { ExercisePicker } from "@/components/exercise-picker";
import { ExerciseRow } from "@/components/exercise-row";
import { ChevronDown, ChevronLeft, PlusIcon } from "@/components/icons";
import { Sheet } from "@/components/sheet";
import { useGym } from "@/components/providers";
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
  const order = override ?? storedIds;
  const orderRef = useRef(storedIds);
  useEffect(() => {
    if (!override) orderRef.current = storedKey ? storedKey.split("|") : [];
  }, [override, storedKey]);

  function onScroll(event: UIEvent<HTMLElement>) {
    const amount = Math.max(0, Math.min(1, event.currentTarget.scrollTop / 36));
    event.currentTarget.parentElement?.style.setProperty("--collapse", String(amount));
  }

  if (gym.status === "loading" && !day) {
    return (
      <div className="screen">
        <div className="boot">
          <div className="spinner" />
        </div>
      </div>
    );
  }

  if (!day) {
    return (
      <div className="screen">
        <header className="nav">
          <button type="button" className="nav-btn" onClick={() => router.push("/")}>
            <ChevronLeft />
            Workouts
          </button>
        </header>
        <p className="empty-copy">This workout isn’t on this phone.</p>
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

  function finishDrag() {
    gym.api.reorder(day!.id, orderRef.current);
    setOverride(null);
  }

  function closeAdd() {
    setAdding(false);
  }

  return (
    <div className="screen">
      <header className="nav">
        <button type="button" className="nav-btn" onClick={() => router.push("/")}>
          <ChevronLeft />
          <strong>Workouts</strong>
        </button>
        <div className="nav-title">{focusName}</div>
        <span className="nav-btn" />
      </header>
      <div className="scroller with-fab" onScroll={onScroll}>
        <h1 className="large-title">{focusName}</h1>
        <button type="button" className="subtitle-btn" onClick={() => setSettings(true)}>
          {formatLongDate(day.date)}
          <ChevronDown />
        </button>
        <p className="progress-line">
          {progress.total === 0
            ? "No exercises yet"
            : progress.done === progress.total
              ? "All done"
              : `${progress.done} of ${progress.total}`}
        </p>
        <Reorder.Group
          as="div"
          axis="y"
          values={order}
          onReorder={(next) => {
            orderRef.current = next;
            setOverride(next);
          }}
          className="group"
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
                onReplace={() => setReplacingId(entry.id)}
                onDragStart={() => undefined}
                onDragEnd={finishDrag}
              />
            );
          })}
        </Reorder.Group>
        {day.entries.length === 0 ? (
          <p className="empty-copy">Add the first exercise for this session.</p>
        ) : null}
      </div>
      {gym.undo ? (
        <div className="undo-bar" role="status">
          <span>Removed {gym.undo.name}</span>
          <button type="button" onClick={() => gym.api.undoDelete()}>
            Undo
          </button>
        </div>
      ) : null}
      <button
        type="button"
        className="fab"
        aria-label="Add exercise"
        data-testid="add-exercise"
        onClick={() => setAdding(true)}
      >
        <PlusIcon />
      </button>

      <Sheet
        open={settings}
        title="Session"
        onClose={() => {
          setSettings(false);
          setConfirmDelete(false);
        }}
      >
        <div className="field">
          <label htmlFor="session-date">Date</label>
          <input
            id="session-date"
            type="date"
            value={day.date}
            onChange={(event) => gym.api.updateDay(day.id, { date: event.target.value })}
          />
        </div>
        <p className="inset-label">Focus</p>
        <div className="focus-grid">
          {FOCUSES.map((name) => (
            <button
              key={name}
              type="button"
              className="chip"
              aria-pressed={day.focus === name}
              onClick={() => gym.api.updateDay(day.id, { focus: name })}
            >
              {name}
            </button>
          ))}
        </div>
        {confirmDelete ? (
          <>
            <p className="empty-copy">Delete this workout and its exercises?</p>
            <button
              type="button"
              className="account danger"
              onClick={() => {
                gym.api.deleteDay(day.id);
                router.push("/");
              }}
            >
              Delete workout
            </button>
            <button type="button" className="account" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="account danger" onClick={() => setConfirmDelete(true)}>
            Delete workout
          </button>
        )}
      </Sheet>

      <Sheet
        open={editing != null}
        title={editing?.name ?? "Exercise"}
        onClose={() => {
          setEditingId(null);
          setConfirmRemove(false);
        }}
      >
        {editing && confirmRemove ? (
          <>
            <p className="empty-copy">Remove {editing.name} from this workout?</p>
            <button
              type="button"
              className="account danger"
              onClick={() => {
                gym.api.deleteEntry(editing.id);
                haptic("warn");
                setEditingId(null);
                setConfirmRemove(false);
              }}
            >
              Remove exercise
            </button>
            <button type="button" className="account" onClick={() => setConfirmRemove(false)}>
              Cancel
            </button>
          </>
        ) : null}
        {editing && !confirmRemove ? (
          <>
            <button
              type="button"
              className="account"
              onClick={() => {
                setHistoryId(editing.id);
                setEditingId(null);
              }}
            >
              Exercise info
            </button>
            <button
              type="button"
              className="account"
              onClick={() => {
                setReplacingId(editing.id);
                setEditingId(null);
              }}
            >
              Replace exercise
            </button>
            <button type="button" className="account danger" onClick={() => setConfirmRemove(true)}>
              Remove from workout
            </button>
          </>
        ) : null}
      </Sheet>

      <Sheet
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
      </Sheet>

      <Sheet open={adding} title="Add exercise" onClose={closeAdd}>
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
      </Sheet>

      <Sheet
        open={sxrTarget != null}
        title="Sets × reps"
        onClose={() => setSxrEntry(null)}
      >
        <div>
          {COMMON_SXR.map((value) => (
            <button
              key={value}
              type="button"
              className="option"
              onClick={() => {
                if (!sxrTarget) return;
                gym.api.setSxr(sxrTarget.id, value);
                haptic("select");
                setSxrEntry(null);
              }}
            >
              <span>{displaySxr(value)}</span>
              {sxrTarget?.sxr === value ? <span className="check-mark">✓</span> : null}
            </button>
          ))}
        </div>
        <div className="field" style={{ marginTop: 16 }}>
          <label htmlFor="custom-sxr">Custom</label>
          <input
            id="custom-sxr"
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
        </div>
        <button
          type="button"
          className="account"
          onClick={() => {
            if (!sxrTarget) return;
            gym.api.setSxr(sxrTarget.id, customSxr.trim() || null);
            setSxrEntry(null);
          }}
        >
          Use custom
        </button>
      </Sheet>

      <Sheet
        open={historyEntry != null}
        title={historyEntry?.name ?? "History"}
        onClose={() => setHistoryId(null)}
      >
        <WeightChart points={history} today={today} />
        {history.length > 0 ? (
          <div>
            {[...history].reverse().slice(0, 12).map((point) => (
              <div key={point.date} className="history-row">
                <span>{formatDay(point.date, today)}</span>
                <span className="muted">
                  {point.weight} kg{point.sxr ? ` · ${displaySxr(point.sxr)}` : ""}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}

