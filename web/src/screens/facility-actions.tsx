import { dataOf, type CommandApi, type components } from "@/api/client";
import { facilitiesKey, facilityKey, staysKey } from "@/api/queries";
import { useCommand } from "@/api/use-command";
import { ActionDialog } from "@/components/action-dialog";
import { Button } from "@/components/ui/button";
import {
  FacilityCapacityField,
  FacilityNameField,
  type FacilityFieldProps,
  type FacilityValues,
} from "@/forms/facility-fields";
import { setServerErrors } from "@/forms/set-server-errors";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ComponentType, type ReactNode, type RefObject } from "react";
import { useForm } from "react-hook-form";
import { FormattedMessage, useIntl } from "react-intl";
import { useRefreshFacility } from "./use-refresh-facility";

type Facility = components["schemas"]["FacilityResponse"];
type CommandResponse = components["schemas"]["CommandResponse"];

/** Named like the field that it changes. */
export type FacilityChange = keyof FacilityValues;

interface Change {
  Field: ComponentType<FacilityFieldProps>;
  description?: ReactNode;
  send: (api: CommandApi, facilityId: string, values: FacilityValues) => Promise<CommandResponse>;
}

const changes: Record<FacilityChange, Change> = {
  name: {
    Field: FacilityNameField,
    send: (api, facilityId, { name }) =>
      dataOf(
        api.PUT("/facilities/{facilityId}/name", {
          params: { path: { facilityId } },
          body: { name },
        }),
      ),
  },
  capacity: {
    Field: FacilityCapacityField,
    description: <FormattedMessage id="change-facility.capacity.description" />,
    send: (api, facilityId, { capacity }) =>
      dataOf(
        api.PUT("/facilities/{facilityId}/capacity", {
          params: { path: { facilityId } },
          body: { capacity },
        }),
      ),
  },
};

interface ChangeFacilityProps {
  facility: Facility;
  change: FacilityChange;
  /** Gets the focus once a command has run. */
  focusAfterwards: RefObject<HTMLElement | null>;
  onSaved: () => void;
}

/**
 * Changes one setting of a facility. The API has an endpoint for each, and so does the screen: one
 * form for both could be saved by half.
 */
export function ChangeFacility({
  facility,
  change,
  focusAfterwards,
  onSaved,
}: ChangeFacilityProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const refresh = useRefreshFacility(facility.id);
  const [open, setOpen] = useState(false);
  const current: FacilityValues = { name: facility.name, capacity: facility.capacity };
  const form = useForm<FacilityValues>({ defaultValues: current });
  const { Field, description, send } = changes[change];

  const changeFacility = useCommand({
    send: (api, values: FacilityValues) => send(api, facility.id, values),
    // The stays come with the facility's name and capacity.
    invalidates: [facilitiesKey, facilityKey(facility.id), staysKey(facility.id)],
  });

  const save = ({ name, capacity }: FacilityValues) => {
    const values = { name: name.trim(), capacity };
    changeFacility.run(values, {
      onSuccess: () => {
        // The facility is being loaded again. Until then the old value would be on the screen.
        queryClient.setQueryData<Facility>(
          facilityKey(facility.id),
          (old) => old && { ...old, [change]: values[change] },
        );
        setOpen(false);
        onSaved();
      },
      onError: (error) => {
        // The dialog shows the command's error, unless the field already does.
        if (setServerErrors(error, [change], form.setError, intl)) changeFacility.reset();
      },
    });
  };

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(current);
        setOpen(next);
      }}
      trigger={
        <Button
          variant="outline"
          size="sm"
          aria-label={intl.formatMessage({ id: `change-facility.${change}` })}
        >
          <FormattedMessage id="change-facility.open" />
        </Button>
      }
      title={<FormattedMessage id={`change-facility.${change}`} />}
      description={description}
      action={<FormattedMessage id="change-facility.action" />}
      onAction={() => void form.handleSubmit(save)()}
      command={changeFacility}
      onClosedAfterError={refresh}
      focusAfterwards={focusAfterwards}
    >
      <Field form={form} />
    </ActionDialog>
  );
}
