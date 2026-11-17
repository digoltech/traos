"use client";

import { CalendarDays, Info, X } from "lucide-react";
import { TourRepeatCalendar } from "./TourRepeatCalendar";
import { weekDays } from "./WeeklyScheduleModal";
import "../../styles/tour-repeat-step.css";

export type TourRepeatMode = "NONE" | "WEEKLY" | "DATES";

const formatDate = (value: string) => new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
}).format(new Date(`${value}T00:00:00.000Z`));

export function TourRepeatStep({
  mode, onModeChange, startDate, weekdays, onWeekdaysChange,
  endDate, onEndDateChange, dates, onDatesChange, previewDates, itemLabel = "tour package", onEditDayTimings,
}: {
  mode: TourRepeatMode;
  onModeChange: (mode: TourRepeatMode) => void;
  startDate: string;
  weekdays: number[];
  onWeekdaysChange: (days: number[]) => void;
  endDate: string;
  onEndDateChange: (date: string) => void;
  dates: string[];
  onDatesChange: (dates: string[]) => void;
  previewDates: string[];
  itemLabel?: string;
  onEditDayTimings?: () => void;
}) {
  return <section className="tour-repeat-step" aria-labelledby="tour-repeat-title">
    <h2 id="tour-repeat-title">Repeat {itemLabel}</h2>
    <p className="tour-repeat-description">Choose when this {itemLabel} should run.</p>
    <div className="tour-repeat-mode-grid" role="group" aria-label={`Repeat ${itemLabel} options`}>
      {(["WEEKLY", "DATES"] as const).map((option) => <button
        type="button"
        key={option}
        className={mode === option ? "selected" : ""}
        aria-pressed={mode === option}
        onClick={() => onModeChange(mode === option ? "NONE" : option)}
      >
        <span className="tour-repeat-radio" aria-hidden="true" />
        <CalendarDays size={21} aria-hidden="true" />
        <span><strong>{option === "WEEKLY" ? "Repeat weekly" : "Repeat on specific dates"}</strong>
          <small>{option === "WEEKLY" ? `Run this ${itemLabel} on selected weekdays (e.g. Tue, Thu, Fri).` : `Run this ${itemLabel} on chosen calendar dates.`}</small>
        </span>
      </button>)}
    </div>
    {mode === "NONE" && <p className="tour-repeat-default-note">One {itemLabel} is the default. Select a repeat option only if you want more dates.</p>}
    {mode === "WEEKLY" && <div className="tour-repeat-detail-panel">
      <h3>Select weekdays</h3>
      <div className="tour-repeat-weekdays">
        {weekDays.map((day, index) => <label key={day} className={weekdays.includes(index) ? "selected" : ""}>
          <input type="checkbox" checked={weekdays.includes(index)} onChange={(event) => onWeekdaysChange(event.target.checked ? [...weekdays, index].sort() : weekdays.filter((value) => value !== index))} />
          {day.slice(0, 3)}
        </label>)}
      </div>
      <label className="tour-repeat-end-date">Repeat until (optional)
        <input type="date" min={startDate} value={endDate} onChange={(event) => onEndDateChange(event.target.value)} />
      </label>
      <p className="tour-repeat-info"><Info size={16} aria-hidden="true" /> Without an end date, {itemLabel}s repeat for four weeks.</p>
      {onEditDayTimings && <button className="button button-secondary" type="button" onClick={onEditDayTimings}>Set day-specific times</button>}
    </div>}
    {mode === "DATES" && <div className="tour-repeat-detail-panel tour-repeat-dates-panel">
      <h3>Select {itemLabel} dates</h3>
      <div className="tour-repeat-dates-layout">
        <div className="tour-repeat-calendar-pane">
          <TourRepeatCalendar startDate={startDate} selected={dates} onChange={onDatesChange} showSummary={false} itemLabel={itemLabel} />
        </div>
        <div className="tour-repeat-selected-pane">
          <h4>Selected dates ({dates.length})</h4>
          {dates.length ? <div className="tour-repeat-date-chips">{dates.map((date) => <button type="button" key={date} aria-label={`Remove ${formatDate(date)}`} onClick={() => onDatesChange(dates.filter((item) => item !== date))}>{formatDate(date)} <X size={13} aria-hidden="true" /></button>)}</div> : <p className="tour-repeat-empty">Choose dates on the calendar.</p>}
          <p className="tour-repeat-info"><Info size={16} aria-hidden="true" /> The {itemLabel} will be available on these selected dates only.</p>
        </div>
      </div>
    </div>}
    {previewDates.length > 0 && <div className="tour-repeat-preview" role="status"><strong>{previewDates.length} {itemLabel} date{previewDates.length === 1 ? "" : "s"} ready</strong><span>{previewDates.map(formatDate).join(" · ")}</span></div>}
  </section>;
}
