"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const DAY_MS = 86400000;
const parseDay = (date: string) => new Date(`${date}T00:00:00.000Z`);
const isoDay = (date: Date) => date.toISOString().slice(0, 10);

export function buildTourRepeatDates(startDate: string, endDate: string, weekdays: number[], exactDates: string[]) {
  const start = parseDay(startDate);
  const end = parseDay(endDate);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start || end.getTime() - start.getTime() > 365 * DAY_MS) return [];
  const selected = new Set(exactDates.filter((date) => date >= startDate && date <= isoDay(new Date(start.getTime() + 365 * DAY_MS))));
  const days = new Set(weekdays);
  for (let time = start.getTime(); time <= end.getTime(); time += DAY_MS) {
    const day = new Date(time);
    if (days.has(day.getUTCDay())) selected.add(isoDay(day));
  }
  return [...selected].sort();
}

export function TourRepeatCalendar({ startDate, selected, onChange, showSummary = true, itemLabel = "tour" }: { startDate: string; selected: string[]; onChange: (dates: string[]) => void; showSummary?: boolean; itemLabel?: string }) {
  const start = startDate && Number.isFinite(parseDay(startDate).getTime()) ? parseDay(startDate) : new Date();
  const [month, setMonth] = useState(() => new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1)));
  const first = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1));
  const max = isoDay(new Date(start.getTime() + 365 * DAY_MS));
  const firstAllowedMonth = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1);
  const lastAllowedDate = parseDay(max);
  const lastAllowedMonth = Date.UTC(lastAllowedDate.getUTCFullYear(), lastAllowedDate.getUTCMonth(), 1);
  const cells = Array.from({ length: first.getUTCDay() + new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate() }, (_, index) => {
    const day = index - first.getUTCDay() + 1;
    return day > 0 ? isoDay(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), day))) : "";
  });
  const move = (offset: number) => setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + offset, 1)));
  return <div className="tour-repeat-calendar">
    <div className="tour-calendar-heading"><strong>{new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(first)}</strong><div><button type="button" aria-label="Previous month" disabled={first.getTime() <= firstAllowedMonth} onClick={() => move(-1)}><ChevronLeft size={17} /></button><button type="button" aria-label="Next month" disabled={first.getTime() >= lastAllowedMonth} onClick={() => move(1)}><ChevronRight size={17} /></button></div></div>
    <div className="tour-calendar-grid" role="group" aria-label={`Select individual ${itemLabel} dates`}>
      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span className="tour-calendar-weekday" key={day}>{day}</span>)}
      {cells.map((date, index) => date ? <button key={date} type="button" disabled={date < (startDate || isoDay(start)) || date > max} aria-pressed={selected.includes(date)} aria-label={new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "UTC" }).format(parseDay(date))} onClick={() => onChange(selected.includes(date) ? selected.filter((item) => item !== date) : [...selected, date].sort())}>{Number(date.slice(-2))}</button> : <span key={`blank-${index}`} />)}
    </div>
    {showSummary && <p>{selected.length ? `${selected.length} exact date${selected.length === 1 ? "" : "s"} selected: ${selected.map((date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(parseDay(date))).join(", ")}` : "Choose individual dates from the calendar, if needed."}</p>}
  </div>;
}
