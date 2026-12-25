import { dataOf, type components, type Warning } from "@/api/client";
import { staysKey } from "@/api/queries";
import { useCommand } from "@/api/use-command";
import { ErrorDetails } from "@/components/error-details";
import { Saving } from "@/components/saving";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/components/use-page-title";
import {
  ExclusiveField,
  NightsFields,
  NoteField,
  PartySizeField,
  StatusField,
} from "@/forms/stay-fields";
import { noteFrom, setStayErrors, type StayValues } from "@/forms/stay-values";
import type { PlainDate } from "@/lib/plain-date";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormattedMessage, useIntl } from "react-intl";
import { StaySaved } from "./stay-saved";

const route = getRouteApi("/registered/facilities/$facilityId/stays/new");

type CreateStay = components["schemas"]["CreateStayRequest"];

/** The fields that show an error. One on another property is shown above the button. */
const fields = ["arrival", "departure", "partySize", "status", "note"] as const;

export function CreateStayScreen() {
  const { facilityId } = route.useParams();
  const navigate = route.useNavigate();
  const intl = useIntl();
  const [saved, setSaved] = useState<{ arrival: PlainDate; warnings: Warning[] } | null>(null);
  const form = useForm<StayValues>({
    defaultValues: {
      arrival: "",
      departure: "",
      status: "tentative",
      isExclusive: false,
      note: "",
    },
  });
  usePageTitle(intl.formatMessage({ id: "create-stay.title" }));

  // What went wrong that has no field to show it at.
  const [formError, setFormError] = useState<Error | null>(null);

  const createStay = useCommand({
    send: (api, body: CreateStay) =>
      dataOf(
        api.POST("/facilities/{facilityId}/stays", { params: { path: { facilityId } }, body }),
      ),
    invalidates: [staysKey(facilityId)],
  });

  const submit = ({ note, ...values }: StayValues) => {
    setFormError(null);
    createStay.run(
      { ...values, note: noteFrom(note) },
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
          if (!setStayErrors(error, fields, form.setError, intl)) setFormError(error);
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
        onSubmit={(event) => void form.handleSubmit(submit)(event)}
        className="flex flex-col gap-5"
      >
        <NightsFields form={form} />
        <PartySizeField form={form} />
        <StatusField form={form} />
        <ExclusiveField form={form} />
        <NoteField form={form} />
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
