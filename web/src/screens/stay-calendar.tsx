import type { components } from "@/api/client";
import { NightRanges } from "@/components/night-ranges";
import {
  addDays,
  daysBetween,
  firstDayOfWeek,
  formatPlainDate,
  formatPlainDay,
  formatPlainWeekday,
  isoWeekday,
  today,
} from "@/lib/plain-date";
import { cn } from "@/lib/utils";
import { Lock, TriangleAlert, Users } from "lucide-react";
import { FormattedMessage, FormattedNumber, useIntl } from "react-intl";
import type { StayRange } from "./stay-range";

type Calendar = components["schemas"]["StayCalendarResponse"];
type Stay = components["schemas"]["StaySummaryResponse"];

const DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

const barStyles = {
  confirmed: "border-primary bg-primary text-primary-foreground",
  tentative: "border-dashed border-foreground bg-background text-foreground",
} as const satisfies Record<Stay["status"], string>;

interface StayCalendarProps {
  range: StayRange;
  calendar: Calendar;
  onSelect: (stayId: string) => void;
}

/**
 * The stays as bars across the nights, a week to a row. A column is a night, not a day: a stay
 * ends in the column before its departure, so one that arrives that day does not overlap it.
 */
export function StayCalendar({ range, calendar, onSelect }: StayCalendarProps) {
  const intl = useIntl();
  const { capacity, stays, nights } = calendar;
  const people = new Map(nights.map((night) => [night.night, night.people]));
  const nightsOver = nights.filter((night) => night.people > capacity).map(({ night }) => night);

  // Nights are counted from the start of the range. Those before 0 only fill up the first week.
  const nightCount = daysBetween(range.from, range.to);
  const firstColumn = (isoWeekday(range.from) - firstDayOfWeek(intl.locale) + 7) % 7;
  const weekCount = Math.ceil((firstColumn + nightCount) / 7);
  const weeks = Array.from({ length: weekCount }, (_, week) => week * 7 - firstColumn);

  return (
    <section aria-labelledby="calendar-title" className="flex flex-col gap-4">
      <h2 id="calendar-title" className="text-lg font-semibold">
        <FormattedMessage id="calendar.title" />
      </h2>
      {nightsOver.length > 0 && (
        <div className="flex gap-3 rounded-lg border border-warning bg-warning-muted p-4 text-warning">
          <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          <div className="flex min-w-0 flex-col gap-2">
            <p className="font-medium">
              <FormattedMessage
                id="warnings.capacity-exceeded"
                values={{ nights: nightsOver.length, capacity }}
              />
            </p>
            <NightRanges nights={nightsOver} />
          </div>
        </div>
      )}
      <div className="overflow-hidden rounded-lg border">
        {/* Every night has its whole date for screen readers. */}
        <div aria-hidden className="grid grid-cols-7 text-center text-xs text-muted-foreground">
          {DAYS.map((day) => (
            <span key={day} className="truncate py-1.5">
              {formatPlainWeekday(intl, addDays(range.from, day - firstColumn))}
            </span>
          ))}
        </div>
        {weeks.map((weekStart) => (
          <Week
            key={weekStart}
            range={range}
            weekStart={weekStart}
            nightCount={nightCount}
            people={people}
            capacity={capacity}
            stays={stays}
            onSelect={onSelect}
          />
        ))}
      </div>
      <Legend capacity={capacity} />
    </section>
  );
}

interface WeekProps {
  range: StayRange;
  weekStart: number;
  nightCount: number;
  people: ReadonlyMap<string, number>;
  capacity: number;
  stays: Stay[];
  onSelect: (stayId: string) => void;
}

function Week({ range, weekStart, nightCount, people, capacity, stays, onSelect }: WeekProps) {
  const intl = useIntl();
  const start = Math.max(weekStart, 0);
  const end = Math.min(weekStart + 7, nightCount);

  const bars = stays.flatMap((stay) => {
    const arrival = daysBetween(range.from, stay.arrival);
    const departure = daysBetween(range.from, stay.departure);
    const first = Math.max(arrival, start);
    const afterLast = Math.min(departure, end);
    if (first >= afterLast) return [];
    return [{ stay, first, afterLast, starts: first === arrival, ends: afterLast === departure }];
  });

  return (
    <div className="border-t pb-1.5">
      <ol
        aria-label={intl.formatMessage(
          { id: "calendar.nights" },
          { night: formatPlainDate(intl, addDays(range.from, start)) },
        )}
        className="grid grid-cols-7"
      >
        {Array.from({ length: end - start }, (_, index) => {
          const night = addDays(range.from, start + index);
          return (
            <Night
              key={night}
              night={night}
              column={start + index - weekStart + 1}
              showMonth={start + index === 0 || night.endsWith("-01")}
              people={people.get(night) ?? 0}
              capacity={capacity}
            />
          );
        })}
      </ol>
      {bars.length > 0 && (
        // The browser puts each bar in the first row where its nights are free.
        <ul
          aria-label={intl.formatMessage(
            { id: "calendar.stays" },
            { night: formatPlainDate(intl, addDays(range.from, start)) },
          )}
          className="grid grid-flow-row-dense grid-cols-7 gap-y-1 pt-1"
        >
          {bars.map(({ stay, first, afterLast, starts, ends }) => (
            <li
              key={stay.id}
              style={{ gridColumn: `${first - weekStart + 1} / ${afterLast - weekStart + 1}` }}
              className={cn("min-w-0", starts && "pl-0.5", ends && "pr-0.5")}
            >
              <button
                type="button"
                onClick={() => {
                  onSelect(stay.id);
                }}
                aria-label={intl.formatMessage(
                  { id: stay.isExclusive ? "calendar.exclusive-stay" : "calendar.stay" },
                  {
                    owner: stay.ownerDisplayName,
                    people: stay.partySize,
                    status: intl.formatMessage({ id: `stays.status.${stay.status}` }),
                    arrival: formatPlainDate(intl, stay.arrival),
                    departure: formatPlainDate(intl, stay.departure),
                  },
                )}
                className={cn(
                  "flex h-7 w-full items-center gap-1 border px-1 text-left text-xs font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset",
                  barStyles[stay.status],
                  // An open end means that the stay goes on in another week or outside the range.
                  starts ? "rounded-l-md" : "border-l-0",
                  ends ? "rounded-r-md" : "border-r-0",
                )}
              >
                {stay.isExclusive && <Lock aria-hidden className="size-3 shrink-0" />}
                <span className="truncate">
                  <FormattedMessage
                    id="calendar.bar"
                    values={{ owner: stay.ownerDisplayName, people: stay.partySize }}
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface NightProps {
  night: string;
  column: number;
  showMonth: boolean;
  people: number;
  capacity: number;
}

function Night({ night, column, showMonth, people, capacity }: NightProps) {
  const intl = useIntl();
  const isOver = people > capacity;
  const isToday = night === today();
  const Icon = isOver ? TriangleAlert : Users;
  return (
    <li
      style={{ gridColumn: column }}
      aria-current={isToday ? "date" : undefined}
      className={cn(
        "flex h-11 min-w-0 flex-col items-center justify-center text-xs",
        isOver && "bg-warning-muted font-semibold text-warning",
      )}
    >
      <span className="sr-only">
        <FormattedMessage
          id={isOver ? "calendar.night-over" : "calendar.night"}
          values={{ night: formatPlainDate(intl, night), people, capacity }}
        />
      </span>
      <span
        aria-hidden
        className={cn("whitespace-nowrap", isToday && "font-bold underline underline-offset-2")}
      >
        {formatPlainDay(intl, night, showMonth)}
      </span>
      {people > 0 && (
        <span
          aria-hidden
          className={cn("flex items-center gap-0.5", !isOver && "text-muted-foreground")}
        >
          <Icon className="size-3 shrink-0" />
          <FormattedNumber value={people} />
        </span>
      )}
    </li>
  );
}

function Legend({ capacity }: { capacity: number }) {
  const swatch = "h-4 w-7 shrink-0 rounded-sm border";
  return (
    <div className="flex flex-col gap-2 text-sm text-muted-foreground">
      <p>
        <FormattedMessage id="calendar.explanation" values={{ capacity }} />
      </p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        <li className="flex items-center gap-2">
          <span aria-hidden className={cn(swatch, barStyles.confirmed)} />
          <FormattedMessage id="stays.status.confirmed" />
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden className={cn(swatch, barStyles.tentative)} />
          <FormattedMessage id="stays.status.tentative" />
        </li>
        <li className="flex items-center gap-2">
          <Lock aria-hidden className="size-4 shrink-0" />
          <FormattedMessage id="stays.exclusive" />
        </li>
        <li className="flex items-center gap-2">
          <TriangleAlert aria-hidden className="size-4 shrink-0 text-warning" />
          <FormattedMessage id="calendar.over-capacity" />
        </li>
      </ul>
    </div>
  );
}
