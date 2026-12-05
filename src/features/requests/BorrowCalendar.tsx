"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export type BorrowDates = { startDate: string; endDate: string };
type Reservation = BorrowDates;

export function rangeIsReserved(dates: BorrowDates, reservations: Reservation[]) {
  return reservations.some((range) =>
    dates.startDate <= range.endDate && range.startDate <= dates.endDate,
  );
}

// Date-only values use UTC for arithmetic, independent of the browser timezone.
function day(value: string) {
  return new Date(value + "T00:00:00Z");
}
function shiftDay(value: string, offset: number) {
  const date = day(value);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
function monthOf(value: string) {
  return value.slice(0, 7) + "-01";
}
function shiftMonth(value: string, offset: number) {
  const date = day(monthOf(value));
  date.setUTCMonth(date.getUTCMonth() + offset);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
  date.setUTCDate(Math.min(day(value).getUTCDate(), last.getUTCDate()));
  return date.toISOString().slice(0, 10);
}
function dateLabel(value: string) {
  return day(value).toLocaleDateString("en", {
    weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC",
  });
}

export function BorrowCalendar({
  today, reservations, value, onChange, disabled = false,
}: {
  today: string;
  reservations: Reservation[];
  value: BorrowDates;
  onChange: (dates: BorrowDates) => void;
  disabled?: boolean;
}) {
  const [month, setMonth] = useState(() => monthOf(value.startDate || today));
  const [choosing, setChoosing] = useState<"start" | "end">("start");
  const [focusedDate, setFocusedDate] = useState(today);
  const grid = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const calendarId = useId();
  const headingId = useId();
  const helpId = useId();

  useEffect(() => {
    if (!pendingFocus.current) return;
    grid.current?.querySelector<HTMLButtonElement>(
      `[data-date="${pendingFocus.current}"]`,
    )?.focus();
    pendingFocus.current = null;
  }, [month, focusedDate]);

  function selectable(date: string) {
    if (disabled || date < today) return false;
    if (rangeIsReserved({ startDate: date, endDate: date }, reservations)) return false;
    return choosing === "start" || !value.startDate || (
      date >= value.startDate &&
      !rangeIsReserved({ startDate: value.startDate, endDate: date }, reservations)
    );
  }

  const nextMonth = shiftMonth(month, 1);
  const dayCount = day(shiftDay(nextMonth, -1)).getUTCDate();
  const dates = Array.from({ length: dayCount }, (_, index) => shiftDay(month, index));
  const cells = [...Array<string | null>(day(month).getUTCDay()).fill(null), ...dates];
  while (cells.length % 7) cells.push(null);
  const tabDate = dates.includes(focusedDate) && selectable(focusedDate)
    ? focusedDate
    : dates.find((date) => date >= (value.startDate || today) && selectable(date))
      ?? dates.find(selectable);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, date: string) {
    const weekday = day(date).getUTCDay();
    const offsets: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
      Home: -weekday, End: 6 - weekday,
    };
    let target: string;
    if (event.key === "PageUp" || event.key === "PageDown") {
      target = shiftMonth(date, event.key === "PageUp" ? -1 : 1);
    } else if (event.key in offsets) {
      target = shiftDay(date, offsets[event.key]);
    } else return;
    event.preventDefault();
    const direction = ["ArrowLeft", "ArrowUp", "Home", "PageUp"].includes(event.key) ? -1 : 1;
    // Skip whole reservations instead of iterating through every booked day.
    let blocked = reservations.find((range) => range.startDate <= target && target <= range.endDate);
    while (blocked) {
      target = shiftDay(direction > 0 ? blocked.endDate : blocked.startDate, direction);
      blocked = reservations.find((range) => range.startDate <= target && target <= range.endDate);
    }
    if (!selectable(target)) return;
    pendingFocus.current = target;
    setFocusedDate(target);
    setMonth(monthOf(target));
  }

  return (
    <fieldset className="borrow-calendar" disabled={disabled}>
      <legend>Borrow dates</legend>
      <div className="calendar-selection">
        <button type="button" className={choosing === "start" ? "selected" : "secondary"}
          aria-pressed={choosing === "start"} aria-controls={calendarId}
          onClick={() => { setChoosing("start"); setMonth(monthOf(value.startDate || today)); }}>
          From: {value.startDate || "Choose date"}
        </button>
        <button type="button" className={choosing === "end" ? "selected" : "secondary"}
          disabled={!value.startDate} aria-pressed={choosing === "end"} aria-controls={calendarId}
          onClick={() => { setChoosing("end"); setMonth(monthOf(value.endDate || value.startDate)); }}>
          Through: {value.endDate || "Choose date"}
        </button>
      </div>
      <p id={helpId} className="calendar-help">
        {choosing === "start" ? "Choose the first day." : "Choose the last day, or choose the same day for a one-day loan."}
        {" "}Grey dates are unavailable. A loan cannot cross a reservation.
      </p>
      <div className="calendar-heading">
        <button type="button" className="secondary" aria-label="Previous month"
          disabled={month <= monthOf(today)} onClick={() => setMonth(shiftMonth(month, -1))}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
        <h3 id={headingId} aria-live="polite">
          {day(month).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" })}
        </h3>
        <button type="button" className="secondary" aria-label="Next month"
          onClick={() => setMonth(nextMonth)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </div>
      <div id={calendarId} ref={grid} role="grid" aria-multiselectable="true"
        aria-labelledby={headingId} aria-describedby={helpId}>
        <div className="calendar-week" role="row">
          {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((name) => (
            <span role="columnheader" key={name} aria-label={name}>{name.slice(0, 2)}</span>
          ))}
        </div>
        {Array.from({ length: cells.length / 7 }, (_, week) => (
          <div className="calendar-week" role="row" key={week}>
            {cells.slice(week * 7, week * 7 + 7).map((date, index) => {
              if (!date) return <div role="gridcell" key={"empty-" + index} />;
              const selected = date === value.startDate || date === value.endDate ||
                (!!value.startDate && !!value.endDate && value.startDate < date && date < value.endDate);
              const booked = rangeIsReserved({ startDate: date, endDate: date }, reservations);
              return (
                <div role="gridcell" aria-selected={selected} aria-disabled={!selectable(date)} key={date}>
                  <button type="button" data-date={date}
                    className={`calendar-day${selected ? " calendar-day-selected" : ""}${booked ? " calendar-day-booked" : ""}`}
                    disabled={!selectable(date)} tabIndex={date === tabDate ? 0 : -1}
                    aria-label={dateLabel(date) + (booked ? ", reserved" : !selectable(date) ? ", unavailable" : "")}
                    aria-current={date === today ? "date" : undefined}
                    onFocus={() => setFocusedDate(date)} onKeyDown={(event) => navigate(event, date)}
                    onClick={() => {
                      if (choosing === "start") {
                        onChange({ startDate: date, endDate: "" });
                        setChoosing("end");
                      } else onChange({ ...value, endDate: date });
                    }}>
                    {day(date).getUTCDate()}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </fieldset>
  );
}
