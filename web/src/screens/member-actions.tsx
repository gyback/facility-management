import { dataOf, type components } from "@/api/client";
import { facilitiesKey, facilityKey, staysKey } from "@/api/queries";
import { useCommand } from "@/api/use-command";
import { ActionDialog } from "@/components/action-dialog";
import { Button } from "@/components/ui/button";
import { RoleField, type FacilityRole } from "@/forms/role-field";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState, type RefObject } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useRefreshFacility } from "./use-refresh-facility";

/** What every action on the members screen needs. */
export interface FacilityActionProps {
  facilityId: string;
  /** Gets the focus once a command has run. */
  focusAfterwards: RefObject<HTMLElement | null>;
  /** Tells the user what a command did. */
  onDone: (notice: string) => void;
}

interface MemberActionProps extends FacilityActionProps {
  member: components["schemas"]["FacilityMemberResponse"];
  /** Whether the member is the user. */
  isSelf: boolean;
}

export function ChangeRole({
  facilityId,
  member: { userId, displayName: name, role: currentRole },
  isSelf,
  focusAfterwards,
  onDone,
}: MemberActionProps) {
  const intl = useIntl();
  const refresh = useRefreshFacility(facilityId);
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<FacilityRole>(currentRole);
  const givesUpAdministration =
    isSelf && currentRole === "administrator" && role !== "administrator";

  const setMemberRole = useCommand({
    send: (api, body: { role: FacilityRole }) =>
      dataOf(
        api.PUT("/facilities/{facilityId}/members/{userId}", {
          params: { path: { facilityId, userId } },
          body,
        }),
      ),
    // The list of facilities has the user's own role.
    invalidates: [facilityKey(facilityId), facilitiesKey],
  });

  const save = () => {
    if (role === currentRole) {
      setOpen(false);
      if (setMemberRole.error) refresh();
      return;
    }
    setMemberRole.run(
      { role },
      {
        onSuccess: () => {
          setOpen(false);
          const newRole = intl.formatMessage({ id: `roles.${role}` });
          onDone(intl.formatMessage({ id: "change-role.done" }, { name, role: newRole }));
        },
      },
    );
  };

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        setRole(currentRole);
        setOpen(next);
      }}
      trigger={
        <Button
          variant="outline"
          size="sm"
          aria-label={intl.formatMessage({ id: "change-role.title" }, { name })}
        >
          <FormattedMessage id="change-role.open" />
        </Button>
      }
      title={<FormattedMessage id="change-role.title" values={{ name }} />}
      acknowledgement={
        givesUpAdministration ? <FormattedMessage id="change-role.self" /> : undefined
      }
      action={<FormattedMessage id="change-role.action" />}
      onAction={save}
      command={setMemberRole}
      onClosedAfterError={refresh}
      focusAfterwards={focusAfterwards}
    >
      <RoleField value={role} onChange={setRole} disabled={setMemberRole.isPending} hideLegend />
    </ActionDialog>
  );
}

export function RemoveMember({
  facilityId,
  facilityName: facility,
  member: { userId, displayName: name },
  isSelf,
  focusAfterwards,
  onDone,
}: MemberActionProps & { facilityName: string }) {
  const intl = useIntl();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refresh = useRefreshFacility(facilityId);
  const [open, setOpen] = useState(false);

  const removeMember = useCommand({
    send: (api) =>
      dataOf(
        api.DELETE("/facilities/{facilityId}/members/{userId}", {
          params: { path: { facilityId, userId } },
        }),
      ),
    // Someone who has left may not load the facility again.
    invalidates: isSelf ? [] : [facilityKey(facilityId)],
  });

  const leave = async () => {
    // Removed rather than invalidated: the next screen would open the facility from the old list.
    queryClient.removeQueries({ queryKey: facilitiesKey });
    await navigate({ to: "/facilities", replace: true });
    queryClient.removeQueries({ queryKey: facilityKey(facilityId) });
    queryClient.removeQueries({ queryKey: staysKey(facilityId) });
  };

  const remove = () => {
    removeMember.run(undefined, {
      onSuccess: () => {
        if (isSelf) {
          void leave();
          return;
        }
        setOpen(false);
        onDone(intl.formatMessage({ id: "remove-member.done" }, { name }));
      },
    });
  };

  return (
    <ActionDialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          variant="outline"
          size="sm"
          aria-label={intl.formatMessage({ id: "remove-member.open-label" }, { name })}
        >
          <FormattedMessage id="remove-member.open" />
        </Button>
      }
      title={
        isSelf ? (
          <FormattedMessage id="remove-member.self.title" values={{ facility }} />
        ) : (
          <FormattedMessage id="remove-member.title" values={{ name }} />
        )
      }
      acknowledgement={
        isSelf ? <FormattedMessage id="remove-member.self.acknowledgement" /> : undefined
      }
      action={<FormattedMessage id="remove-member.open" />}
      onAction={remove}
      command={removeMember}
      onClosedAfterError={refresh}
      focusAfterwards={focusAfterwards}
    >
      <p>
        <FormattedMessage
          id={isSelf ? "remove-member.self.description" : "remove-member.description"}
        />
      </p>
    </ActionDialog>
  );
}
