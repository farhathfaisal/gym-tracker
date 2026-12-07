"use client";

import { Reorder, useDragControls } from "framer-motion";
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { CheckMark, GripIcon } from "@/components/icons";
import {
  displayNote,
  displaySxr,
  formatWeight,
  parseWeightInput,
  stepWeight,
  type Entry,
} from "@/lib/domain";
import { haptic } from "@/lib/haptics";
import type { GymController } from "@/lib/controller";
import { cn } from "@/lib/utils";

const OPEN_X = -160;
const MAX_X = -180;

export function ExerciseRow({
  entry,
  api,
  onSxr,
  onReplace,
  onInfo,
  onEdit,
  onDragStart,
  onDragEnd,
}: {
  entry: Entry;
  api: GymController;
  onSxr: () => void;
  onReplace: () => void;
  onInfo: () => void;
  onEdit: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const controls = useDragControls();
  const frontRef = useRef<HTMLDivElement>(null);
  const xRef = useRef(0);
  const openRef = useRef(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [pop, setPop] = useState(false);
  const note = displayNote(entry.notes);
  const shown = draft ?? formatWeight(entry.weight);

  function setX(x: number, animate: boolean) {
    const node = frontRef.current;
    if (!node) return;
    node.style.transition = animate
      ? "transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)"
      : "none";
    node.style.transform = `translateX(${x}px)`;
  }

  function closeActions() {
    openRef.current = false;
    setX(0, true);
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("button, input, a, [data-nodrag]")) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = openRef.current ? OPEN_X : 0;
    xRef.current = origin;
    let locked: "x" | "y" | null = null;

    function move(ev: PointerEvent) {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!locked) {
        if (Math.hypot(dx, dy) < 8) return;
        locked = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        if (locked === "y") {
          cleanup();
          return;
        }
      }
      const next = Math.min(0, Math.max(MAX_X, origin + dx));
      xRef.current = next;
      setX(next, false);
    }

    function up() {
      if (locked === "x") {
        const x = xRef.current;
        if (x < OPEN_X / 2) {
          openRef.current = true;
          setX(OPEN_X, true);
        } else {
          openRef.current = false;
          setX(0, true);
        }
      }
      cleanup();
    }

    function cleanup() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    }

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  function bump(delta: number) {
    setDraft(null);
    api.setWeight(entry.id, stepWeight(entry.weight, delta));
    haptic("select");
  }

  return (
    <Reorder.Item
      as="div"
      value={entry.id}
      dragListener={false}
      dragControls={controls}
      className={cn("entry", entry.done && "done")}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <div className="entry-actions">
        <button
          type="button"
          className="entry-info"
          aria-label={`Weight history for ${entry.name}`}
          onClick={() => {
            closeActions();
            onInfo();
          }}
        >
          Info
        </button>
        <button
          type="button"
          className="entry-edit"
          aria-label={`Edit ${entry.name}`}
          onClick={() => {
            closeActions();
            onEdit();
          }}
        >
          Edit
        </button>
      </div>
      <div className="entry-front" ref={frontRef} onPointerDown={onPointerDown}>
        <button
          type="button"
          className="handle"
          data-nodrag
          aria-label={`Reorder ${entry.name}`}
          data-testid="reorder-handle"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onDragStart();
            controls.start(event);
          }}
        >
          <GripIcon />
        </button>
        <div className="entry-body">
          <button
            type="button"
            className="name-btn font-heading"
            aria-label={`Replace ${entry.name}`}
            data-testid="replace-exercise"
            onClick={onReplace}
          >
            {entry.name}
          </button>
          <div className="sxr-row">
            <button type="button" className="sxr-btn" data-testid="sxr" onClick={onSxr}>
              {displaySxr(entry.sxr)}
            </button>
          </div>
          {note ? <div className="note">{note}</div> : null}
          <div className="weight-row">
            <button
              type="button"
              className="step"
              aria-label={`Decrease ${entry.name} by 2.5 kilograms`}
              onClick={() => bump(-2.5)}
            >
              −
            </button>
            <input
              className="weight"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label={`Weight for ${entry.name} in kilograms`}
              data-testid="weight"
              placeholder="–"
              value={shown}
              onFocus={(event) => {
                setDraft(formatWeight(entry.weight));
                event.currentTarget.scrollIntoView({ block: "center" });
              }}
              onChange={(event) => {
                const raw = event.target.value;
                setDraft(raw);
                const parsed = parseWeightInput(raw);
                if (parsed.ok) api.setWeight(entry.id, parsed.value);
              }}
              onBlur={() => setDraft(null)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
            <span className="unit">kg</span>
            <button
              type="button"
              className="step"
              aria-label={`Increase ${entry.name} by 2.5 kilograms`}
              data-testid="weight-inc"
              onClick={() => bump(2.5)}
            >
              +
            </button>
          </div>
        </div>
        <button
          type="button"
          className="check-btn"
          aria-pressed={entry.done}
          aria-label={entry.done ? `Mark ${entry.name} not done` : `Mark ${entry.name} done`}
          data-testid="check"
          onClick={() => {
            const next = !entry.done;
            if (next) setPop(true);
            api.setDone(entry.id, next);
            haptic("tick");
          }}
        >
          <span
            className={cn("check", entry.done && "on", pop && "pop")}
            onAnimationEnd={() => setPop(false)}
          >
            {entry.done ? <CheckMark /> : null}
          </span>
        </button>
      </div>
    </Reorder.Item>
  );
}
