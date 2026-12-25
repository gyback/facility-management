import { ApiError } from "@/api/api-error";
import { dataOf, type components, type Warning } from "@/api/client";
import { staysKey } from "@/api/queries";
import { useCommand } from "@/api/use-command";
import { ErrorDetails } from "@/components/error-details";
import { Saving } from "@/components/saving";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { usePageTitle } from "@/components/use-page-title";
import { FormField } from "@/forms/form-field";
import { setServerErrors } from "@/forms/set-server-errors";
import { useDateRules } from "@/forms/use-date-rules";
import { errorMessageId } from "@/i18n/api-messages";
import type { PlainDate } from "@/lib/plain-date";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormattedMessage, useIntl } from "react-intl";
import { StaySaved } from "./stay-saved";

const route = getRouteApi("/registered/facilities/$facilityId/stays/new");

type CreateStay = components["schemas"]["CreateStayRequest"];

/** Named like the request's properties, so the API's errors find their fields. */
type Values = Omit<CreateStay, "note"> & { note: string };

/** The fields that show an error. One on another property is shown above the button. */
const fields = ["arrival", "departure", "partySize", "status", "note"] as const;
const statuses = ["tentative", "confirmed"] as const satisfies CreateStay["status"][];

export function CreateStayScreen() {
  const { facilityId } = route.useParams();
  const navigate = route.useNavigate();
  const intl = useIntl();
  const [saved, setSaved] = useState<{ arrival: PlainDate; warnings: Warning[] } | null>(null);
  const { register, handleSubmit, setError, getValues, formState } = useForm<Values>({
    defaultValues: {
      arrival: "",
      departure: "",
      status: "tentative",
      isExclusive: false,
      note: "",
    },
  });
  const { errors } = formState;
  usePageTitle(intl.formatMessage({ id: "create-stay.title" }));
  const { required, after } = useDateRules();

  // What went wrong that has no field to show it at.
  const [formError, setFormError] = useState<Error | null>(null);

  const createStay = useCommand({
    send: (api, body: CreateStay) =>
      dataOf(
        api.POST("/facilities/{facilityId}/stays", { params: { path: { facilityId } }, body }),
      ),
    invalidates: [staysKey(facilityId)],
  });

  const submit = ({ note, ...values }: Values) => {
    setFormError(null);
    createStay.run(
      { ...values, note: note.trim() === "" ? null : note },
      {
        onSuccess: ({ warnings }) => {
          if (warnings.length > 0) {
            setSaved({ arrival: values.arrival, warnings });
            return;
          }
          // Starts at the new stay, so that it is on the screen whatever its dates are.
          void navigate({
            to: "/facilities/$facilityId",
            params: { facilityId },
            search: { from: values.arrival },
            replace: true,
          });
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === "exclusive-stay-overlaps") {
            // A problem about the dates, although the API does not name a property. The other
            // fields that can solve it have `arrival` in their `deps`, which clears the error.
            setError(
              "arrival",
              { type: error.code, message: intl.formatMessage({ id: errorMessageId(error) }) },
              { shouldFocus: true },
            );
          } else if (!setServerErrors(error, fields, setError, intl)) {
            setFormError(error);
          }
        },
      },
    );
  };

  if (saved) return <StaySaved facilityId={facilityId} {...saved} />;

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5">
      <h1 className="text-2xl font-semibold">
        <FormattedMessage id="create-stay.title" />
      </h1>
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(submit)(event)}
        className="flex flex-col gap-5"
      >
        <div className="grid grid-cols-2 items-start gap-3">
          <FormField
            label={<FormattedMessage id="create-stay.arrival" />}
            error={errors.arrival?.message}
          >
            {(control) => (
              <Input
                type="date"
                max="9999-12-31"
                {...control}
                {...register("arrival", { ...required, deps: "departure" })}
              />
            )}
          </FormField>
          <FormField
            label={<FormattedMessage id="create-stay.departure" />}
            error={errors.departure?.message}
          >
            {(control) => (
              <Input
                type="date"
                max="9999-12-31"
                {...control}
                {...register("departure", {
                  ...required,
                  ...after(() => getValues("arrival")),
                  deps: "arrival",
                })}
              />
            )}
          </FormField>
        </div>
        <FormField
          label={<FormattedMessage id="create-stay.party-size" />}
          error={errors.partySize?.message}
        >
          {(control) => (
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              {...control}
              {...register("partySize", {
                ...required,
                valueAsNumber: true,
                validate: (people) =>
                  Number.isInteger(people) ||
                  intl.formatMessage({ id: "create-stay.whole-number" }),
              })}
            />
          )}
        </FormField>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium">
            <FormattedMessage id="create-stay.status" />
          </legend>
          {statuses.map((status) => (
            <label key={status} className="flex min-h-9 items-center gap-3">
              <input
                type="radio"
                value={status}
                className="size-5 accent-primary"
                {...register("status")}
              />
              <FormattedMessage id={`stays.status.${status}`} />
            </label>
          ))}
          {errors.status && <p className="text-sm text-destructive">{errors.status.message}</p>}
        </fieldset>
        <label className="flex min-h-9 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            {...register("isExclusive", { deps: "arrival" })}
          />
          <FormattedMessage id="create-stay.exclusive" />
        </label>
        <FormField label={<FormattedMessage id="create-stay.note" />} error={errors.note?.message}>
          {(control) => <Textarea {...control} {...register("note")} />}
        </FormField>
        {formError && (
          <div role="alert" className="flex flex-col gap-1 text-destructive">
            <ErrorDetails error={formError} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={createStay.isPending}>
            <FormattedMessage id="create-stay.action" />
          </Button>
          {/* Leaving would not stop the command, and would lose its warnings. */}
          {!createStay.isPending && (
            <Button asChild variant="ghost">
              <Link to="/facilities/$facilityId" params={{ facilityId }}>
                <FormattedMessage id="create-stay.cancel" />
              </Link>
            </Button>
          )}
        </div>
        {createStay.isPending && <Saving />}
      </form>
    </div>
  );
}
