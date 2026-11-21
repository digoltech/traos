"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { Button } from "../../ui/Button";

export const weekDays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export type WeeklySchedule = {
  weekdays: number[];
  endDate: string;
  dayTimings: {
    weekday: number;
    departureTime?: string;
    arrivalTime?: string;
  }[];
};

export function WeeklyScheduleModal({
  value,
  startDate,
  departureTime,
  arrivalTime,
  onSave,
  onClose,
}: {
  value: WeeklySchedule;
  startDate: string;
  departureTime: string;
  arrivalTime: string;
  onSave: (value: WeeklySchedule) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [schedule, setSchedule] = useState(value);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current;
    const focus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
      focus?.focus();
    };
  }, []);
  useEffect(() => {
    if (error) {
      const alert = dialog.current?.querySelector<HTMLElement>("[role=alert]");
      alert?.scrollIntoView({ block: "center", behavior: "smooth" });
      alert?.focus({ preventScroll: true });
    }
  }, [error]);
  function timing(
    day: number,
    key: "departureTime" | "arrivalTime",
    time: string,
  ) {
    setSchedule((current) => ({
      ...current,
      dayTimings: [
        ...current.dayTimings.filter((row) => row.weekday !== day),
        {
          ...current.dayTimings.find((row) => row.weekday === day),
          weekday: day,
          [key]: time || undefined,
        },
      ],
    }));
  }
  return (
    <dialog
      ref={dialog}
      className="trip-weekly-modal"
      aria-labelledby="weekly-title"
      aria-describedby="weekly-description"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        noValidate
        onChangeCapture={() => setError("")}
        onSubmit={(event) => {
          event.preventDefault();
          if (!schedule.weekdays.length)
            return setError("Choose at least one day of the week.");
          if (
            schedule.endDate &&
            (schedule.endDate < startDate ||
              (Date.parse(schedule.endDate) - Date.parse(startDate)) /
                86400000 >
                365)
          )
            return setError(
              "Repeat until must be on or after the travel date, and within one year.",
            );
          onSave({
            ...schedule,
            dayTimings: schedule.dayTimings.filter((row) =>
              schedule.weekdays.includes(row.weekday),
            ),
          });
        }}
      >
        <div className="trip-modal-heading">
          <span className="trip-icon">
            <CalendarDays size={22} />
          </span>
          <button
            type="button"
            className="trip-icon-button"
            aria-label="Close weekly schedule"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
        <h2 id="weekly-title">Repeat weekly</h2>
        <p id="weekly-description">
          Choose your service days. Add different departure or destination
          arrival times for any day if needed.
        </p>
        {error && (
          <div className="trip-form-error" role="alert" tabIndex={-1}>
            {error}
          </div>
        )}
        <fieldset>
          <legend>
            Days of the week <span className="required-mark">*</span>
          </legend>
          <label className="trip-select-all">
            <input
              type="checkbox"
              checked={schedule.weekdays.length === 7}
              onChange={(event) =>
                setSchedule((current) => ({
                  ...current,
                  weekdays: event.target.checked ? [0, 1, 2, 3, 4, 5, 6] : [],
                }))
              }
            />{" "}
            Select all days
          </label>
          <div className="trip-weekdays">
            {weekDays.map((day, weekday) => (
              <label
                key={day}
                className={
                  schedule.weekdays.includes(weekday) ? "selected" : ""
                }
              >
                <input
                  type="checkbox"
                  checked={schedule.weekdays.includes(weekday)}
                  onChange={(event) =>
                    setSchedule((current) => ({
                      ...current,
                      weekdays: event.target.checked
                        ? [...current.weekdays, weekday].sort()
                        : current.weekdays.filter((item) => item !== weekday),
                    }))
                  }
                />
                <span>{day.slice(0, 3)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="trip-day-timings">
          {schedule.weekdays.map((weekday) => {
            const row = schedule.dayTimings.find(
              (item) => item.weekday === weekday,
            );
            return (
              <div className="trip-day-row" key={weekday}>
                <strong>{weekDays[weekday]}</strong>
                <label>
                  Departure <small>Optional</small>
                  <input
                    type="time"
                    aria-label={`${weekDays[weekday]} departure`}
                    value={row?.departureTime ?? ""}
                    onChange={(event) =>
                      timing(weekday, "departureTime", event.target.value)
                    }
                  />
                  <span className="trip-field-help">
                    {departureTime
                      ? `Default: ${departureTime.slice(11)}`
                      : "Uses trip departure"}
                  </span>
                </label>
                <label>
                  Destination arrival <small>Optional</small>
                  <input
                    type="time"
                    aria-label={`${weekDays[weekday]} arrival`}
                    value={row?.arrivalTime ?? ""}
                    onChange={(event) =>
                      timing(weekday, "arrivalTime", event.target.value)
                    }
                  />
                  <span className="trip-field-help">
                    {arrivalTime
                      ? `Default: ${arrivalTime.slice(11)}`
                      : "Not set by default"}
                  </span>
                </label>
              </div>
            );
          })}
        </div>
        <p className="trip-field-help">
          An arrival time at or before departure means the next day.
        </p>
        <label className="trip-end-date">
          <span className="trip-end-date-heading">
            <strong>Repeat until</strong>
            <small>Optional</small>
          </span>
          <input
            type="date"
            min={startDate}
            value={schedule.endDate}
            onChange={(event) =>
              setSchedule((current) => ({
                ...current,
                endDate: event.target.value,
              }))
            }
          />
          <span className="trip-field-help trip-end-date-help">
            Leave blank to generate the next 4 weeks, starting from the travel
            date. You can create another series later.
          </span>
        </label>
        <div className="trip-modal-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Apply schedule</Button>
        </div>
      </form>
    </dialog>
  );
}
