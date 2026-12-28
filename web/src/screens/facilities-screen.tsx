import { useApi } from "@/api/api-context";
import { currentUserQuery, facilitiesQuery } from "@/api/queries";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { ReloadError } from "@/components/reload-error";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/components/use-page-title";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate } from "@tanstack/react-router";
import { useRef } from "react";
import { FormattedMessage, useIntl } from "react-intl";

export function FacilitiesScreen() {
  usePageTitle(useIntl().formatMessage({ id: "facilities.title" }));
  const api = useApi();
  const facilities = useQuery(facilitiesQuery(api));
  const canCreate = useQuery(currentUserQuery(api)).data?.canCreateFacilities === true;
  const { data, error, refetch } = facilities;
  const heading = useRef<HTMLHeadingElement>(null);

  if (!data) {
    return error ? <ErrorState error={error} onRetry={() => void refetch()} /> : <Loading />;
  }

  const [first, ...others] = data;
  if (first && others.length === 0) {
    // There is nothing to choose. `replace` keeps the Back button from returning here.
    return <Navigate to="/facilities/$facilityId" params={{ facilityId: first.id }} replace />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">
          <FormattedMessage id="facilities.title" />
        </h1>
        {canCreate && (
          <Button asChild variant="outline">
            <Link to="/facilities/new">
              <FormattedMessage id="facilities.create" />
            </Link>
          </Button>
        )}
      </div>
      <ReloadError queries={[facilities]} focusAfterwards={heading} />
      {data.length === 0 ? (
        // Not known after a failed reload. The user may just have been given access.
        !error && (
          <p>
            <FormattedMessage id="facilities.empty" />
          </p>
        )
      ) : (
        <ul className="flex flex-col gap-3">
          {data.map(({ id, name, capacity, role }) => (
            <li key={id}>
              <Link
                to="/facilities/$facilityId"
                params={{ facilityId: id }}
                className="block rounded-lg border p-4 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <p className="font-medium break-words">{name}</p>
                <p className="text-sm text-muted-foreground">
                  <FormattedMessage id="facilities.capacity" values={{ capacity }} />
                </p>
                <p className="text-sm text-muted-foreground">
                  <FormattedMessage id={`facilities.role.${role}`} />
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
