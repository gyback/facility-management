import { useApi } from "@/api/api-context";
import { ApiError } from "@/api/api-error";
import { currentUserQuery, facilitiesQuery, facilityQuery } from "@/api/queries";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { ReloadError } from "@/components/reload-error";
import { usePageTitle } from "@/components/use-page-title";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { InvitationsSection } from "./invitations-section";
import { ChangeRole, RemoveMember } from "./member-actions";

const route = getRouteApi("/registered/facilities/$facilityId/members");

/** Who belongs to a facility. Its administrators also manage the members and invitations here. */
export function MembersScreen() {
  const intl = useIntl();
  const { facilityId } = route.useParams();
  const api = useApi();
  const facilities = useQuery(facilitiesQuery(api));
  const facility = useQuery(facilityQuery(api, facilityId));
  const userId = useQuery(currentUserQuery(api)).data?.userId;
  const heading = useRef<HTMLHeadingElement>(null);
  // What the last command did. The number tells two notices with the same text apart.
  const [notice, setNotice] = useState({ number: 0, text: "" });
  const showNotice = (text: string) => {
    setNotice(({ number }) => ({ number: number + 1, text }));
  };

  const title = facility.data
    ? intl.formatMessage({ id: "members.title" }, { facility: facility.data.name })
    : intl.formatMessage({ id: "members.title-without-facility" });
  usePageTitle(title);

  // Someone who has been removed must not keep seeing the members they saw before.
  const isGone = facility.error instanceof ApiError && facility.error.code === "not-found";
  const error = isGone
    ? facility.error
    : ((facility.data ? null : facility.error) ?? (facilities.data ? null : facilities.error));
  if (error) {
    const retry = () => {
      void facility.refetch();
      void facilities.refetch();
    };
    return <ErrorState error={error} onRetry={retry} />;
  }
  if (!facility.data || !facilities.data) return <Loading />;

  const { name, members } = facility.data;
  // Decides only what to show. The API decides what is allowed.
  const isAdministrator =
    facilities.data.find(({ id }) => id === facilityId)?.role === "administrator";
  const actions = { facilityId, focusAfterwards: heading, onDone: showNotice };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          to="/facilities/$facilityId"
          params={{ facilityId }}
          className="self-start text-sm underline underline-offset-4"
        >
          <FormattedMessage id="members.back" />
        </Link>
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold break-words outline-none">
          {title}
        </h1>
        <p role="status">
          {/* A new element each time, or a screen reader would not read the same text again. */}
          <span key={notice.number}>{notice.text}</span>
        </p>
      </div>
      <ReloadError queries={[facility, facilities]} focusAfterwards={heading} />
      <ul className="flex flex-col gap-3">
        {members.map((member) => {
          const isSelf = member.userId === userId;
          return (
            <li
              key={member.userId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
            >
              <div className="min-w-0">
                <p className="font-medium break-words">
                  {isSelf ? (
                    <FormattedMessage id="members.you" values={{ name: member.displayName }} />
                  ) : (
                    member.displayName
                  )}
                </p>
                <p className="text-sm text-muted-foreground">
                  <FormattedMessage id={`roles.${member.role}`} />
                </p>
              </div>
              {isAdministrator && (
                <div className="flex flex-wrap gap-2">
                  <ChangeRole member={member} isSelf={isSelf} {...actions} />
                  <RemoveMember member={member} isSelf={isSelf} facilityName={name} {...actions} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {isAdministrator && <InvitationsSection {...actions} />}
    </div>
  );
}
