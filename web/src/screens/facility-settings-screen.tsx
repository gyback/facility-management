import { useApi } from "@/api/api-context";
import { ApiError } from "@/api/api-error";
import { facilitiesQuery, facilityQuery } from "@/api/queries";
import { Detail } from "@/components/detail";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { ReloadError } from "@/components/reload-error";
import { usePageTitle } from "@/components/use-page-title";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { ChangeFacility, type FacilityChange } from "./facility-actions";

const route = getRouteApi("/registered/facilities/$facilityId/settings");

/** A facility's name and capacity. Its administrators change them here. */
export function FacilitySettingsScreen() {
  const intl = useIntl();
  const { facilityId } = route.useParams();
  const api = useApi();
  const facilities = useQuery(facilitiesQuery(api));
  const facility = useQuery(facilityQuery(api, facilityId));
  const heading = useRef<HTMLHeadingElement>(null);
  // How many changes were saved, which tells their notices apart.
  const [saved, setSaved] = useState(0);

  const title = facility.data
    ? intl.formatMessage({ id: "facility-settings.title" }, { facility: facility.data.name })
    : intl.formatMessage({ id: "facility-settings.title-without-facility" });
  usePageTitle(title);

  // Someone who has been removed must not keep seeing the facility.
  const isGone = facility.error instanceof ApiError && facility.error.code === "not-found";
  const error = isGone
    ? facility.error
    : ((facility.data ? null : facility.error) ?? (facilities.data ? null : facilities.error));
  if (error) {
    const retry = () => {
      void facility.refetch();
      void facilities.refetch();
    };
    return <ErrorState error={error} onRetry={retry} />;
  }
  if (!facility.data || !facilities.data) return <Loading />;

  const { data } = facility;
  // Decides only what to show. The API decides what is allowed.
  const isAdministrator =
    facilities.data.find(({ id }) => id === facilityId)?.role === "administrator";
  const changeButton = (change: FacilityChange) =>
    isAdministrator && (
      <ChangeFacility
        facility={data}
        change={change}
        focusAfterwards={heading}
        onSaved={() => {
          setSaved((count) => count + 1);
        }}
      />
    );

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5">
      <div className="flex flex-col gap-1">
        <Link
          to="/facilities/$facilityId"
          params={{ facilityId }}
          className="self-start text-sm underline underline-offset-4"
        >
          <FormattedMessage id="facility-settings.back" />
        </Link>
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold break-words outline-none">
          {title}
        </h1>
        {/* Always there, and with aria-live, which keeps it readable while a dialog hides the rest
            of the page. Otherwise a screen reader could miss the text. */}
        <div role="status" aria-live="polite">
          {saved > 0 && (
            // A new element each time, or a screen reader would not read the same text again.
            <p key={saved}>
              <FormattedMessage id="change-facility.done" />
            </p>
          )}
        </div>
      </div>
      <ReloadError queries={[facility, facilities]} focusAfterwards={heading} />
      {!isAdministrator && (
        <p>
          <FormattedMessage id="facility-settings.administrators-only" />
        </p>
      )}
      <dl className="flex flex-col divide-y rounded-lg border px-4">
        <Detail
          label={<FormattedMessage id="facility-fields.name" />}
          action={changeButton("name")}
        >
          {data.name}
        </Detail>
        <Detail
          label={<FormattedMessage id="facility-fields.capacity" />}
          action={changeButton("capacity")}
        >
          <FormattedMessage id="stays.party-size" values={{ people: data.capacity }} />
        </Detail>
      </dl>
    </div>
  );
}
