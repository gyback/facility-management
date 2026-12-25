import { useApi } from "@/api/api-context";
import { facilitiesQuery } from "@/api/queries";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { useQuery } from "@tanstack/react-query";
import { FormattedMessage } from "react-intl";

export function FacilitiesScreen() {
  const { data, error, refetch } = useQuery(facilitiesQuery(useApi()));

  if (!data) {
    return error ? <ErrorState error={error} onRetry={() => void refetch()} /> : <Loading />;
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">
        <FormattedMessage id="facilities.title" />
      </h1>
      {data.length === 0 ? (
        <p>
          <FormattedMessage id="facilities.empty" />
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.map(({ id, name, capacity }) => (
            <li key={id} className="rounded-lg border p-4">
              <p className="font-medium">{name}</p>
              <p className="text-sm text-muted-foreground">
                <FormattedMessage id="facilities.capacity" values={{ capacity }} />
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
