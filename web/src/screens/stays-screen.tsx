import { useApi } from "@/api/api-context";
import { ApiError } from "@/api/api-error";
import type { components } from "@/api/client";
import { currentUserQuery, facilitiesQuery, staysQuery } from "@/api/queries";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { ReloadError } from "@/components/reload-error";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/components/use-page-title";
import { addDays, daysBetween, formatPlainDate } from "@/lib/plain-date";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { StayCalendar } from "./stay-calendar";
import type { StayRange } from "./stay-range";
import { StayRangeForm } from "./stay-range-form";

const route = getRouteApi("/registered/facilities/$facilityId");

/** The stays at a facility in a range of nights, on a calendar and as a list with the details. */
export function StaysScreen() {
  const intl = useIntl();
  const { facilityId } = route.useParams();
  const range = route.useSearch();
  const navigate = route.useNavigate();
  const api = useApi();
  const facilities = useQuery(facilitiesQuery(api)).data;
  const canCreate = useQuery(currentUserQuery(api)).data?.canCreateFacilities === true;
  const stays = useQuery(staysQuery(api, facilityId, range));
  const { data, error, refetch } = stays;
  const heading = useRef<HTMLHeadingElement>(null);

  // The list has the name while another range loads, and when a range is refused. The title does
  // without the name until either is there. Only the stays decide what can be shown.
  const facility = facilities?.find(({ id }) => id === facilityId);
  const facilityName = data?.facilityName ?? facility?.name;
  const title = facilityName
    ? intl.formatMessage({ id: "stays.title" }, { facility: facilityName })
    : intl.formatMessage({ id: "stays.title-without-facility" });
  usePageTitle(title);

  const isRangeRefused = error instanceof ApiError && error.code === "validation-failed";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        {facilities !== undefined && facilities.length > 1 && (
          <Link to="/facilities" className="self-start text-sm underline underline-offset-4">
            <FormattedMessage id="stays.all-facilities" />
          </Link>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1
            ref={heading}
            tabIndex={-1}
            className="min-w-0 text-2xl font-semibold break-words outline-none"
          >
            {title}
          </h1>
          <Button asChild>
            <Link to="/facilities/$facilityId/stays/new" params={{ facilityId }}>
              <FormattedMessage id="stays.create" />
            </Link>
          </Button>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Link
            to="/facilities/$facilityId/members"
            params={{ facilityId }}
            className="underline underline-offset-4"
          >
            <FormattedMessage id="stays.members" />
          </Link>
          {/* Decides only what to show. The API decides what is allowed. */}
          {facility?.role === "administrator" && (
            <Link
              to="/facilities/$facilityId/settings"
              params={{ facilityId }}
              className="underline underline-offset-4"
            >
              <FormattedMessage id="stays.settings" />
            </Link>
          )}
          {/* The list of places has this link too, but it sends someone with one place here. */}
          {canCreate && facilities?.length === 1 && (
            <Link to="/facilities/new" className="underline underline-offset-4">
              <FormattedMessage id="facilities.create" />
            </Link>
          )}
        </div>
      </div>
      <StayRangeForm range={range} error={error} onChange={(search) => void navigate({ search })} />
      {/* As long as the refused range, the ones before and after it would be refused too. */}
      {!isRangeRefused && <RangeLinks facilityId={facilityId} range={range} />}
      {data ? (
        <>
          {/* The form says why a range is refused, and trying again would not help. */}
          <ReloadError queries={isRangeRefused ? [] : [stays]} focusAfterwards={heading} />
          <StayCalendar range={range} calendar={data} />
          {/* Not known to be empty after a failed reload. The user may just have planned a stay. */}
          {(data.stays.length > 0 || !error) && <StayList stays={data.stays} />}
        </>
      ) : isRangeRefused ? null : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <Loading />
      )}
    </div>
  );
}

/** The nights before and after the ones on screen, as many as there are now. */
function RangeLinks({ facilityId, range }: { facilityId: string; range: StayRange }) {
  const nights = daysBetween(range.from, range.to);
  // The form says what is wrong with such a range.
  if (nights <= 0) return null;
  return (
    <div className="flex justify-between gap-3">
      <Button asChild variant="outline">
        <Link
          to="/facilities/$facilityId"
          params={{ facilityId }}
          search={{ from: addDays(range.from, -nights), to: range.from }}
        >
          <ChevronLeft aria-hidden />
          <FormattedMessage id="stays.earlier" />
        </Link>
      </Button>
      <Button asChild variant="outline">
        <Link
          to="/facilities/$facilityId"
          params={{ facilityId }}
          search={{ from: range.to, to: addDays(range.to, nights) }}
        >
          <FormattedMessage id="stays.later" />
          <ChevronRight aria-hidden />
        </Link>
      </Button>
    </div>
  );
}

function StayList({ stays }: { stays: components["schemas"]["StaySummaryResponse"][] }) {
  const intl = useIntl();
  if (stays.length === 0) {
    return (
      <p>
        <FormattedMessage id="stays.empty" />
      </p>
    );
  }
  return (
    <section aria-labelledby="details-title" className="flex flex-col gap-3">
      <h2 id="details-title" className="text-lg font-semibold">
        <FormattedMessage id="stays.details" />
      </h2>
      <ul className="flex flex-col gap-3">
        {stays.map((stay) => (
          <li key={stay.id} className="flex flex-col gap-1 rounded-lg border p-4">
            <Link
              to="/stays/$stayId"
              params={{ stayId: stay.id }}
              className="self-start font-medium break-words underline underline-offset-4"
            >
              {stay.ownerDisplayName}
            </Link>
            <p>
              <FormattedMessage
                id="stays.dates"
                values={{
                  arrival: formatPlainDate(intl, stay.arrival),
                  departure: formatPlainDate(intl, stay.departure),
                }}
              />
            </p>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <li>
                <FormattedMessage id="stays.party-size" values={{ people: stay.partySize }} />
              </li>
              <li>
                <FormattedMessage id={`stays.status.${stay.status}`} />
              </li>
              {stay.isExclusive && (
                <li>
                  <FormattedMessage id="stays.exclusive" />
                </li>
              )}
            </ul>
            {stay.note !== null && (
              <p className="text-sm break-words whitespace-pre-line">{stay.note}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
