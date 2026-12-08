"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { today, toISODate } from "@/lib/date";

/**
 * Gives every date box in the app the same calendar. The boxes stay ordinary <input type="date">, so typing,
 * forms and validation work as before; only the browser's own popup is replaced. Phones and tablets keep their
 * native picker, which is easier with a finger.
 */

const WIDTH = 296;
const HEIGHT = 360;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

interface Open {
  input: HTMLInputElement;
  top: number;
  left: number;
  year: number;
  month: number; // 0-11
}

const dateBox = (target: EventTarget | null) =>
  target instanceof HTMLInputElement && target.type === "date" && !target.disabled && !target.readOnly ? target : null;

/** Puts a value into the box so that React and the form both notice. */
function setValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

export default function DatePopup() {
  const [open, setOpen] = useState<Open | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const click = (e: MouseEvent) => {
      const input = dateBox(e.target);
      if (!input) {
        if (!box.current?.contains(e.target as Node)) setOpen(null);
        return;
      }
      e.preventDefault();
      const r = input.getBoundingClientRect();
      const below = r.bottom + 6 + HEIGHT <= window.innerHeight;
      const shown = new Date((input.value || today()) + "T00:00:00");
      setOpen({
        input,
        top: below ? r.bottom + 6 : Math.max(8, r.top - HEIGHT - 6),
        left: Math.max(8, Math.min(r.left, window.innerWidth - WIDTH - 8)),
        year: shown.getFullYear(),
        month: shown.getMonth(),
      });
    };
    const key = (e: KeyboardEvent) => {
      if (!box.current) return;
      if (e.key === "Escape") e.stopPropagation(); // close the calendar only, not the dialog under it
      if (e.key === "Escape" || e.key === "Tab" || e.key === "Enter") {
        if (e.key !== "Tab" && box.current.contains(e.target as Node) && e.key === "Enter") return;
        setOpen(null);
      }
    };
    const moved = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(null);
    };

    document.addEventListener("click", click, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("scroll", moved, true);
    window.addEventListener("resize", moved);
    return () => {
      document.removeEventListener("click", click, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", moved, true);
      window.removeEventListener("resize", moved);
    };
  }, []);

  if (!open) return null;

  const { input, year, month } = open;
  const value = input.value;
  const allowed = (iso: string) => (!input.min || iso >= input.min) && (!input.max || iso <= input.max);
  const pick = (iso: string) => {
    setValue(input, iso);
    setOpen(null);
    input.focus();
  };
  const show = (y: number, m: number) => {
    const d = new Date(y, m, 1);
    setOpen({ ...open, year: d.getFullYear(), month: d.getMonth() });
  };

  const first = (new Date(year, month, 1).getDay() + 6) % 7; // Monday first
  const days = Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - first + i));
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 21 }, (_, i) => thisYear - 15 + i);
  if (!years.includes(year)) years.push(year);
  years.sort((a, b) => a - b);

  const arrow = "flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground";
  const choose = "h-8 rounded-lg border-0 bg-transparent px-2 text-sm font-semibold hover:bg-muted";

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label="Choose a date"
      className="fixed z-[70] rounded-2xl border border-border bg-card p-3 text-foreground shadow-xl"
      style={{ top: open.top, left: open.left, width: WIDTH }}
    >
      <div className="mb-2 flex items-center justify-between gap-1">
        <button type="button" aria-label="Previous month" className={arrow} onClick={() => show(year, month - 1)}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <select aria-label="Month" className={choose} value={month} onChange={(e) => show(year, Number(e.target.value))}>
          {MONTHS.map((m, i) => (
            <option key={m} value={i}>{m}</option>
          ))}
        </select>
        <select aria-label="Year" className={choose} value={year} onChange={(e) => show(Number(e.target.value), month)}>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <button type="button" aria-label="Next month" className={arrow} onClick={() => show(year, month + 1)}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAYS.map((d) => (
          <span key={d} className="py-1 text-xs font-semibold uppercase text-muted-foreground">{d}</span>
        ))}
        {days.map((d) => {
          const iso = toISODate(d);
          const chosen = iso === value;
          return (
            <button
              key={iso}
              type="button"
              disabled={!allowed(iso)}
              aria-pressed={chosen}
              onClick={() => pick(iso)}
              className={`h-9 rounded-lg text-sm tabular-nums disabled:cursor-not-allowed disabled:opacity-30 ${
                chosen
                  ? "bg-primary font-semibold text-primary-foreground shadow-sm"
                  : `hover:bg-primary/10 hover:text-primary ${d.getMonth() === month ? "" : "text-muted-foreground/50"} ${
                      iso === today() ? "font-semibold text-primary ring-1 ring-inset ring-primary/40" : ""
                    }`
              }`}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex justify-between border-t border-border pt-2 text-sm font-medium">
        <button type="button" className="rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted" onClick={() => pick("")}>
          Clear
        </button>
        <button
          type="button"
          disabled={!allowed(today())}
          className="rounded-lg px-3 py-1.5 text-primary hover:bg-primary/10 disabled:opacity-30"
          onClick={() => pick(today())}
        >
          Today
        </button>
      </div>
    </div>,
    document.body
  );
}
