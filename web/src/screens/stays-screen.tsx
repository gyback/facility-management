import { useApi } from "@/api/api-context";
import { ApiError } from "@/api/api-error";
import type { components } from "@/api/client";
import { facilitiesQuery, staysQuery } from "@/api/queries";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/components/use-page-title";
import { formatPlainDate } from "@/lib/plain-date";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { FormattedMessage, useIntl } from "react-intl";
import { StayRangeForm } from "./stay-range-form";

const route = getRouteApi("/registered/facilities/$facilityId");

/** The stays at a facility in a range of nights. The calendar view is #10. */
export function StaysScreen() {
  const intl = useIntl();
  const { facilityId } = route.useParams();
  const range = route.useSearch();
  const navigate = route.useNavigate();
  const api = useApi();
  const facilities = useQuery(facilitiesQuery(api)).data;
  const { data, error, refetch } = useQuery(staysQuery(api, facilityId, range));

  // The list has the name while another range loads, and when a range is refused. The title does
  // without the name until either is there. Only the stays decide what can be shown.
  const facilityName = data?.facilityName ?? facilities?.find(({ id }) => id === facilityId)?.name;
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
          <h1 className="min-w-0 text-2xl font-semibold break-words">{title}</h1>
          <Button asChild>
            <Link to="/facilities/$facilityId/stays/new" params={{ facilityId }}>
              <FormattedMessage id="stays.create" />
            </Link>
          </Button>
        </div>
      </div>
      <StayRangeForm range={range} error={error} onChange={(search) => void navigate({ search })} />
      {data ? (
        <StayList stays={data.stays} />
      ) : isRangeRefused ? null : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <Loading />
      )}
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
    <ul className="flex flex-col gap-3">
      {stays.map((stay) => (
        <li key={stay.id} className="flex flex-col gap-1 rounded-lg border p-4">
          <p className="font-medium break-words">{stay.ownerDisplayName}</p>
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
  );
}
