import { useApi } from "@/api/api-context";
import { ApiError } from "@/api/api-error";
import { dataOf } from "@/api/client";
import { currentUserKey, currentUserQuery, facilitiesKey } from "@/api/queries";
import { useCommand } from "@/api/use-command";
import { ErrorDetails } from "@/components/error-details";
import { Saving } from "@/components/saving";
import { Button } from "@/components/ui/button";
import { useFocusOnMount } from "@/components/use-focus-on-mount";
import { usePageTitle } from "@/components/use-page-title";
import {
  FacilityCapacityField,
  FacilityNameField,
  type FacilityValues,
} from "@/forms/facility-fields";
import { setServerErrors } from "@/forms/set-server-errors";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormattedMessage, useIntl } from "react-intl";

export function CreateFacilityScreen() {
  const intl = useIntl();
  // Decides only what to show. The API decides what is allowed. AppLayout has loaded the user.
  const canCreate = useQuery(currentUserQuery(useApi())).data?.canCreateFacilities === true;
  usePageTitle(
    intl.formatMessage({
      id: canCreate ? "create-facility.title" : "create-facility.not-allowed.title",
    }),
  );
  return canCreate ? <CreateFacilityForm /> : <NotAllowed />;
}

function CreateFacilityForm() {
  const intl = useIntl();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const form = useForm<FacilityValues>({ defaultValues: { name: "" } });
  // What went wrong that has no field to show it at.
  const [formError, setFormError] = useState<Error | null>(null);

  const createFacility = useCommand({
    send: (api, body: FacilityValues) => dataOf(api.POST("/facilities", { body })),
    invalidates: [facilitiesKey],
  });

  const submit = ({ name, capacity }: FacilityValues) => {
    setFormError(null);
    createFacility.run(
      { name: name.trim(), capacity },
      {
        onSuccess: ({ id }) => {
          // Removed rather than invalidated: the next screens would go by the list without it.
          queryClient.removeQueries({ queryKey: facilitiesKey });
          void navigate({
            to: "/facilities/$facilityId",
            params: { facilityId: id },
            replace: true,
          });
        },
        onError: (error) => {
          if (setServerErrors(error, ["name", "capacity"], form.setError, intl)) return;
          setFormError(error);
          if (error instanceof ApiError && error.status === 403) {
            // The right may have been taken away. If so, this screen says that instead.
            void queryClient.invalidateQueries({ queryKey: currentUserKey });
          }
        },
      },
    );
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5">
      <h1 className="text-2xl font-semibold">
        <FormattedMessage id="create-facility.title" />
      </h1>
      <form
        noValidate
        onSubmit={(event) => void form.handleSubmit(submit)(event)}
        className="flex flex-col gap-5"
      >
        <FacilityNameField form={form} />
        <FacilityCapacityField form={form} />
        {formError && (
          <div role="alert" className="flex flex-col gap-1 text-destructive">
            <ErrorDetails error={formError} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={createFacility.isPending}>
            <FormattedMessage id="create-facility.action" />
          </Button>
          {/* Leaving would not stop the command. */}
          {!createFacility.isPending && (
            <Button asChild variant="ghost">
              <Link to="/facilities">
                <FormattedMessage id="create-facility.cancel" />
              </Link>
            </Button>
          )}
        </div>
        {createFacility.isPending && <Saving />}
      </form>
    </div>
  );
}

function NotAllowed() {
  // It can take the place of the form that had the focus.
  const heading = useFocusOnMount<HTMLHeadingElement>();
  return (
    <div className="mx-auto flex max-w-md flex-col items-start gap-5">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">
        <FormattedMessage id="create-facility.not-allowed.title" />
      </h1>
      <p>
        <FormattedMessage id="create-facility.not-allowed.description" />
      </p>
      <Button asChild>
        <Link to="/facilities">
          <FormattedMessage id="create-facility.not-allowed.action" />
        </Link>
      </Button>
    </div>
  );
}
