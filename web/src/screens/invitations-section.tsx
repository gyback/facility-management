import { useApi } from "@/api/api-context";
import { dataOf, type components } from "@/api/client";
import { invitationsKey, invitationsQuery } from "@/api/queries";
import { useCommand } from "@/api/use-command";
import { ActionDialog } from "@/components/action-dialog";
import { ErrorDetails } from "@/components/error-details";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { ReloadError } from "@/components/reload-error";
import { Saving } from "@/components/saving";
import { Button } from "@/components/ui/button";
import { RoleField, type FacilityRole } from "@/forms/role-field";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { InvitationLink } from "./invitation-link";
import type { FacilityActionProps } from "./member-actions";
import { useRefreshFacility } from "./use-refresh-facility";

/** Inviting people, and the invitations that nobody has accepted yet. For administrators. */
export function InvitationsSection(props: FacilityActionProps) {
  const { facilityId } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  const [role, setRole] = useState<FacilityRole>("member");
  const createInvitation = useCommand({
    send: (api, body: { role: FacilityRole }) =>
      dataOf(
        api.POST("/facilities/{facilityId}/invitations", {
          params: { path: { facilityId } },
          body,
        }),
      ),
    invalidates: [invitationsKey(facilityId)],
  });
  const { data: created, error, isPending, reset } = createInvitation;

  const startOver = () => {
    setRole("member");
    reset();
  };

  return (
    <>
      <section aria-labelledby="invite-title" className="flex flex-col gap-4">
        <h2
          ref={heading}
          id="invite-title"
          tabIndex={-1}
          className="text-lg font-semibold outline-none"
        >
          <FormattedMessage id="invite.title" />
        </h2>
        {created ? (
          <InvitationLink
            link={created.link}
            expiresAt={created.expiresAt}
            onDone={() => {
              startOver();
              // The button that had the focus is about to go.
              heading.current?.focus();
            }}
          />
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              createInvitation.run({ role });
            }}
            className="flex flex-col items-start gap-4"
          >
            <RoleField value={role} onChange={setRole} disabled={isPending} />
            {error && (
              <div role="alert" className="flex flex-col gap-1 text-destructive">
                <ErrorDetails error={error} />
              </div>
            )}
            <Button type="submit" disabled={isPending}>
              <FormattedMessage id="invite.action" />
            </Button>
            {isPending && <Saving />}
          </form>
        )}
      </section>
      <PendingInvitations
        {...props}
        onRevoked={(id) => {
          // Its link no longer works, so it must not stay on the screen.
          if (id === created?.id) startOver();
        }}
      />
    </>
  );
}

type PendingProps = FacilityActionProps & { onRevoked: (invitationId: string) => void };

function PendingInvitations({ onRevoked, ...props }: PendingProps) {
  const intl = useIntl();
  const { facilityId } = props;
  const invitations = useQuery(invitationsQuery(useApi(), facilityId));
  const { data, error } = invitations;
  const heading = useRef<HTMLHeadingElement>(null);
  const refresh = useRefreshFacility(facilityId);

  return (
    <section aria-labelledby="invitations-title" className="flex flex-col gap-3">
      <h2
        ref={heading}
        id="invitations-title"
        tabIndex={-1}
        className="text-lg font-semibold outline-none"
      >
        <FormattedMessage id="invitations.title" />
      </h2>
      {data && <ReloadError queries={[invitations]} onRetry={refresh} focusAfterwards={heading} />}
      {!data ? (
        error ? (
          // Refused if the user is no longer an administrator, so the role is loaded again too.
          <ErrorState error={error} onRetry={refresh} />
        ) : (
          <Loading />
        )
      ) : data.length === 0 ? (
        // Not known after a failed reload. The user may just have created the first one.
        !error && (
          <p>
            <FormattedMessage id="invitations.empty" />
          </p>
        )
      ) : (
        <ul className="flex flex-col gap-3">
          {data.map((invitation) => (
            <li
              key={invitation.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  <FormattedMessage id={`roles.${invitation.role}`} />
                </p>
                <p className="text-sm text-muted-foreground">
                  <FormattedMessage
                    id="invitations.created"
                    values={{ date: intl.formatDate(invitation.createdAt, dateAndTime) }}
                  />
                </p>
                <p className="text-sm text-muted-foreground">
                  <FormattedMessage
                    id="invitations.expires"
                    values={{ date: intl.formatDate(invitation.expiresAt, dateAndTime) }}
                  />
                </p>
              </div>
              <RevokeInvitation invitation={invitation} onRevoked={onRevoked} {...props} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const dateAndTime = { dateStyle: "medium", timeStyle: "short" } as const;

function RevokeInvitation({
  facilityId,
  invitation: { id: invitationId, role, createdAt },
  focusAfterwards,
  onDone,
  onRevoked,
}: PendingProps & { invitation: components["schemas"]["FacilityInvitationResponse"] }) {
  const intl = useIntl();
  const refresh = useRefreshFacility(facilityId);
  const [open, setOpen] = useState(false);

  const revokeInvitation = useCommand({
    send: (api) =>
      dataOf(
        api.DELETE("/facilities/{facilityId}/invitations/{invitationId}", {
          params: { path: { facilityId, invitationId } },
        }),
      ),
    invalidates: [invitationsKey(facilityId)],
  });

  const revoke = () => {
    revokeInvitation.run(undefined, {
      onSuccess: () => {
        setOpen(false);
        onRevoked(invitationId);
        onDone(intl.formatMessage({ id: "revoke-invitation.done" }));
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
          aria-label={intl.formatMessage(
            { id: "revoke-invitation.open-label" },
            {
              role: intl.formatMessage({ id: `roles.${role}` }),
              date: intl.formatDate(createdAt, dateAndTime),
            },
          )}
        >
          <FormattedMessage id="revoke-invitation.open" />
        </Button>
      }
      title={<FormattedMessage id="revoke-invitation.title" />}
      description={<FormattedMessage id="revoke-invitation.description" />}
      action={<FormattedMessage id="revoke-invitation.open" />}
      onAction={revoke}
      command={revokeInvitation}
      onClosedAfterError={refresh}
      focusAfterwards={focusAfterwards}
    />
  );
}
