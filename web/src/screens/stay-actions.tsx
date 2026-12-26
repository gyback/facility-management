import { dataOf, type CommandApi, type components, type Warning } from "@/api/client";
import { stayKey, staysKey } from "@/api/queries";
import { useCommand } from "@/api/use-command";
import { ActionDialog } from "@/components/action-dialog";
import { Button } from "@/components/ui/button";
import {
  ExclusiveField,
  NightsFields,
  NoteField,
  PartySizeField,
  StatusField,
} from "@/forms/stay-fields";
import { noteFrom, setStayErrors, type StayFieldProps, type StayValues } from "@/forms/stay-values";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState, type ComponentType, type RefObject } from "react";
import { useForm } from "react-hook-form";
import { FormattedMessage, useIntl } from "react-intl";

type Stay = components["schemas"]["StayResponse"];
type CommandResponse = components["schemas"]["CommandResponse"];

export type StayChange = "nights" | "party-size" | "status" | "exclusive" | "note";

interface Change {
  Fields: ComponentType<StayFieldProps>;
  /** The fields that show an error. One on another property is shown above the buttons. */
  errorFields: readonly (keyof StayValues)[];
  send: (api: CommandApi, stayId: string, values: StayValues) => Promise<CommandResponse>;
}

const pathOf = (stayId: string) => ({ path: { stayId } });

const changes: Record<StayChange, Change> = {
  nights: {
    Fields: NightsFields,
    errorFields: ["arrival", "departure"],
    send: (api, stayId, { arrival, departure }) =>
      dataOf(
        api.PUT("/stays/{stayId}/nights", {
          params: pathOf(stayId),
          body: { arrival, departure },
        }),
      ),
  },
  "party-size": {
    Fields: PartySizeField,
    errorFields: ["partySize"],
    send: (api, stayId, { partySize }) =>
      dataOf(
        api.PUT("/stays/{stayId}/party-size", { params: pathOf(stayId), body: { partySize } }),
      ),
  },
  status: {
    Fields: StatusField,
    errorFields: ["status"],
    send: (api, stayId, { status }) =>
      dataOf(api.PUT("/stays/{stayId}/status", { params: pathOf(stayId), body: { status } })),
  },
  exclusive: {
    Fields: ExclusiveField,
    errorFields: [],
    send: (api, stayId, { isExclusive }) =>
      dataOf(
        api.PUT("/stays/{stayId}/exclusive", { params: pathOf(stayId), body: { isExclusive } }),
      ),
  },
  note: {
    Fields: NoteField,
    errorFields: ["note"],
    send: (api, stayId, { note }) =>
      dataOf(
        api.PUT("/stays/{stayId}/note", {
          params: pathOf(stayId),
          body: { note: noteFrom(note) },
        }),
      ),
  },
};

function valuesOf({ arrival, departure, partySize, status, isExclusive, note }: Stay): StayValues {
  return { arrival, departure, partySize, status, isExclusive, note: note ?? "" };
}

interface StayActionProps {
  stay: Stay;
  /** Gets the focus once a command has run. */
  focusAfterwards: RefObject<HTMLElement | null>;
}

/**
 * Loads the stay and the facility's stays again after a command failed, which can mean that someone
 * else changed them.
 */
function useRefreshStay({ id, facilityId }: Stay) {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [stayKey(id), staysKey(facilityId)]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
}

/**
 * Changes one thing about a stay. The API has an endpoint for each, and so does the screen: one
 * form for all of them could be saved by half. It would also have no order to send them in that
 * always works, because an exclusive stay can need its nights changed first, or last.
 */
export function ChangeStay({
  stay,
  change,
  focusAfterwards,
  onSaved,
}: StayActionProps & { change: StayChange; onSaved: (warnings: Warning[]) => void }) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const refresh = useRefreshStay(stay);
  const [open, setOpen] = useState(false);
  const form = useForm<StayValues>({ defaultValues: valuesOf(stay) });
  const { Fields, errorFields, send } = changes[change];

  const changeStay = useCommand({
    send: (api, values: StayValues) => send(api, stay.id, values),
    invalidates: [stayKey(stay.id), staysKey(stay.facilityId)],
  });

  const save = (values: StayValues) => {
    changeStay.run(values, {
      onSuccess: ({ warnings }) => {
        // The stay is being loaded again. Until then the old values would be on the screen, and in
        // the dialog if it is opened again, where saving one date would put the other one back.
        queryClient.setQueryData<Stay>(
          stayKey(stay.id),
          (old) => old && { ...old, ...values, note: noteFrom(values.note) },
        );
        setOpen(false);
        onSaved(warnings);
      },
      onError: (error) => {
        // The dialog shows the command's error, unless a field already does.
        if (setStayErrors(error, errorFields, form.setError, intl)) changeStay.reset();
      },
    });
  };

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(valuesOf(stay));
        setOpen(next);
      }}
      trigger={
        <Button
          variant="outline"
          size="sm"
          aria-label={intl.formatMessage({ id: `change-stay.${change}` })}
        >
          <FormattedMessage id="change-stay.open" />
        </Button>
      }
      title={<FormattedMessage id={`change-stay.${change}`} />}
      action={<FormattedMessage id="change-stay.action" />}
      onAction={() => void form.handleSubmit(save)()}
      command={changeStay}
      onClosedAfterError={refresh}
      focusAfterwards={focusAfterwards}
    >
      <Fields form={form} />
    </ActionDialog>
  );
}

export function DeleteStay({ stay, focusAfterwards }: StayActionProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refresh = useRefreshStay(stay);
  const [open, setOpen] = useState(false);
  const { id: stayId, facilityId, arrival } = stay;

  const deleteStay = useCommand({
    send: (api) => dataOf(api.DELETE("/stays/{stayId}", { params: pathOf(stayId) })),
    // Not the stay itself: this screen would load it again, and say that it is gone.
    invalidates: [staysKey(facilityId)],
  });

  const leave = async () => {
    await navigate({
      to: "/facilities/$facilityId",
      params: { facilityId },
      search: { from: arrival },
      replace: true,
    });
    queryClient.removeQueries({ queryKey: stayKey(stayId) });
  };

  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button variant="outline">
          <FormattedMessage id="delete-stay.open" />
        </Button>
      }
      title={<FormattedMessage id="delete-stay.title" />}
      description={<FormattedMessage id="delete-stay.description" />}
      action={<FormattedMessage id="delete-stay.open" />}
      onAction={() => {
        deleteStay.run(undefined, { onSuccess: () => void leave() });
      }}
      command={deleteStay}
      onClosedAfterError={refresh}
      focusAfterwards={focusAfterwards}
    />
  );
}
