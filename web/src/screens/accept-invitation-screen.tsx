import { useApi } from "@/api/api-context";
import { ApiError } from "@/api/api-error";
import { dataOf, type components, type ProblemCode } from "@/api/client";
import { currentUserKey, currentUserQuery, facilitiesKey } from "@/api/queries";
import { useCommand } from "@/api/use-command";
import { forgetInvitationToken, readInvitationToken } from "@/auth/invitation-token";
import { ErrorDetails } from "@/components/error-details";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { Saving } from "@/components/saving";
import { Screen } from "@/components/screen";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFocusOnMount } from "@/components/use-focus-on-mount";
import { usePageTitle } from "@/components/use-page-title";
import { FormField } from "@/forms/form-field";
import { setServerErrors } from "@/forms/set-server-errors";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormattedMessage, useIntl } from "react-intl";

type Accept = components["schemas"]["AcceptInvitationRequest"];

/** The answers after which trying the same invitation again is no use. */
const rejections = [
  "invitation-expired",
  "invitation-used",
  "not-found",
  "already-facility-member",
] as const satisfies ProblemCode[];
interface Rejection {
  reason: (typeof rejections)[number];
  /** The place an existing member already belongs to, if the API says which. */
  facilityId?: string | undefined;
}

function rejectionOf(error: Error): Rejection | undefined {
  const problem = error instanceof ApiError ? error.problem : undefined;
  const reason = rejections.find((code) => code === problem?.code);
  if (!reason) return undefined;
  return {
    reason,
    facilityId: problem?.code === "already-facility-member" ? problem.facilityId : undefined,
  };
}

/** Also for someone who is not registered yet: accepting an invitation is how they become so. */
export function AcceptInvitationScreen() {
  usePageTitle(useIntl().formatMessage({ id: "accept-invitation.title" }));
  // Kept here too, because the stored one is gone before the next screen is there.
  const [token] = useState(readInvitationToken);
  const [rejection, setRejection] = useState<Rejection | null>(null);

  if (token === null) return <NoInvitation reason="missing" />;
  if (rejection) return <NoInvitation {...rejection} />;
  return <Invitation token={token} onRejected={setRejection} />;
}

function NoInvitation({
  reason,
  facilityId,
}: Omit<Rejection, "reason"> & { reason: Rejection["reason"] | "missing" }) {
  const heading = useFocusOnMount<HTMLHeadingElement>();
  return (
    <Screen
      title={<FormattedMessage id={`accept-invitation.${reason}.title`} />}
      headingRef={heading}
    >
      <p>
        <FormattedMessage id={`accept-invitation.${reason}.description`} />
      </p>
      <Button asChild>
        {facilityId !== undefined ? (
          <Link to="/facilities/$facilityId" params={{ facilityId }}>
            <FormattedMessage id="accept-invitation.open-place" />
          </Link>
        ) : (
          <Link to="/">
            <FormattedMessage
              id={
                // The place is missing when they were added to it at the same moment.
                reason === "already-facility-member"
                  ? "accept-invitation.open-places"
                  : "not-found.action"
              }
            />
          </Link>
        )}
      </Button>
    </Screen>
  );
}

interface InvitationProps {
  token: string;
  onRejected: (rejection: Rejection) => void;
}

function Invitation(props: InvitationProps) {
  const { data, error, refetch } = useQuery(currentUserQuery(useApi()));

  if (data) return <AcceptForm user={data} {...props} />;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  return <Loading />;
}

function AcceptForm({
  user,
  token,
  onRejected,
}: InvitationProps & { user: components["schemas"]["CurrentUserResponse"] }) {
  const intl = useIntl();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<Error | null>(null);
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: { displayName: "" },
  });

  const accept = useCommand({
    send: (api, body: Accept) => dataOf(api.POST("/invitations/accept", { body })),
    invalidates: [facilitiesKey],
  });

  // Removed rather than invalidated: until the answer is there, the old one would show the "ask
  // for an invitation" screen to someone who has just been registered.
  const forget = () => {
    forgetInvitationToken();
    queryClient.removeQueries({ queryKey: currentUserKey });
  };

  const submit = ({ displayName }: { displayName: string }) => {
    setFormError(null);
    accept.run(
      { token, displayName: displayName.trim() === "" ? null : displayName },
      {
        onSuccess: ({ facilityId }) => {
          forget();
          void navigate({ to: "/facilities/$facilityId", params: { facilityId }, replace: true });
        },
        onError: (error) => {
          const rejection = rejectionOf(error);
          if (rejection) {
            forget();
            onRejected(rejection);
          } else if (!setServerErrors(error, ["displayName"], setError, intl)) {
            setFormError(error);
          }
        },
      },
    );
  };

  return (
    <Screen title={<FormattedMessage id="accept-invitation.title" />}>
      <p>
        <FormattedMessage id="accept-invitation.description" />
      </p>
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(submit)(event)}
        className="flex w-full flex-col gap-5"
      >
        {user.isRegistered ? (
          // The API ignores a name for someone who has one already.
          <p className="break-words">
            <FormattedMessage
              id="accept-invitation.joining-as"
              values={{ name: user.displayName }}
            />
          </p>
        ) : (
          <FormField
            label={<FormattedMessage id="accept-invitation.display-name" />}
            hint={
              user.displayName === null ? undefined : (
                <FormattedMessage
                  id="accept-invitation.display-name.hint"
                  values={{ name: user.displayName }}
                />
              )
            }
            error={formState.errors.displayName?.message}
          >
            {(control) => (
              <Input
                autoComplete="name"
                {...control}
                {...register("displayName", {
                  // Without a name of their own from signing in, there is nothing to fall back on.
                  validate: (name) =>
                    user.displayName !== null ||
                    name.trim() !== "" ||
                    intl.formatMessage({ id: "validation.required" }),
                })}
              />
            )}
          </FormField>
        )}
        {formError && (
          <div role="alert" className="flex flex-col gap-1 text-destructive">
            <ErrorDetails error={formError} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={accept.isPending}>
            <FormattedMessage id="accept-invitation.action" />
          </Button>
          {!accept.isPending && <SignOutButton />}
        </div>
        {accept.isPending && <Saving />}
      </form>
    </Screen>
  );
}
