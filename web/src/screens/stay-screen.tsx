import { useApi } from "@/api/api-context";
import { ApiError } from "@/api/api-error";
import type { Warning } from "@/api/client";
import { currentUserQuery, facilitiesQuery, stayQuery } from "@/api/queries";
import { CommentThread } from "@/comments/comment-thread";
import { stayComments } from "@/comments/stay-comments";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { ReloadError } from "@/components/reload-error";
import { usePageTitle } from "@/components/use-page-title";
import { Warnings } from "@/components/warnings";
import { formatPlainDate } from "@/lib/plain-date";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useRef, useState, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { ChangeStay, DeleteStay, type StayChange } from "./stay-actions";

const route = getRouteApi("/registered/stays/$stayId");

/** One stay. Its owner changes and deletes it here, and an administrator can delete it. */
export function StayScreen() {
  const intl = useIntl();
  const { stayId } = route.useParams();
  const api = useApi();
  const stayResult = useQuery(stayQuery(api, stayId));
  const { data: stay, error, refetch } = stayResult;
  const facilities = useQuery(facilitiesQuery(api)).data;
  const userId = useQuery(currentUserQuery(api)).data?.userId;
  const heading = useRef<HTMLHeadingElement>(null);
  // What the last change led to. The number tells two of them apart.
  const [saved, setSaved] = useState<{ number: number; warnings: Warning[] } | null>(null);

  // These decide only what to show. The API decides what is allowed.
  const isOwner = stay !== undefined && stay.ownerId === userId;
  const facility = facilities?.find(({ id }) => id === stay?.facilityId);

  const title = !stay
    ? intl.formatMessage({ id: "stay.title-without-owner" })
    : isOwner
      ? intl.formatMessage({ id: "stay.title-own" })
      : intl.formatMessage({ id: "stay.title" }, { owner: stay.ownerDisplayName });
  usePageTitle(title);

  // A deleted stay is gone for everyone but administrators, also if it was on the screen before.
  const isGone = error instanceof ApiError && error.code === "not-found";
  if (error && (isGone || !stay)) {
    return <ErrorState error={error} onRetry={() => void refetch()} />;
  }
  if (!stay) return <Loading />;

  const isDeleted = stay.deletedAt !== null;
  const isAdministrator = facility?.role === "administrator";
  const canDelete = !isDeleted && (isOwner || isAdministrator);
  const changeButton = (change: StayChange) =>
    isOwner &&
    !isDeleted && (
      <ChangeStay
        stay={stay}
        change={change}
        focusAfterwards={heading}
        onSaved={(warnings) => {
          setSaved((previous) => ({ number: (previous?.number ?? 0) + 1, warnings }));
        }}
      />
    );

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5">
      <div className="flex flex-col gap-1">
        <Link
          to="/facilities/$facilityId"
          params={{ facilityId: stay.facilityId }}
          search={{ from: stay.arrival }}
          className="self-start text-sm underline underline-offset-4"
        >
          <FormattedMessage id="stay.back" />
        </Link>
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold break-words outline-none">
          {title}
        </h1>
        {facility && <p className="break-words text-muted-foreground">{facility.name}</p>}
        {/* Always there, and with aria-live, which keeps it readable while a dialog hides the rest
            of the page. Otherwise a screen reader could miss the text. */}
        <div role="status" aria-live="polite">
          {saved && !isDeleted && (
            // A new element each time, or a screen reader would not read the same text again.
            <div key={saved.number} className="flex flex-col gap-3 pt-4">
              <p>
                <FormattedMessage id="change-stay.done" />
              </p>
              <Warnings warnings={saved.warnings} />
            </div>
          )}
        </div>
      </div>
      <ReloadError queries={[stayResult]} focusAfterwards={heading} />
      {stay.deletedAt !== null && (
        <p className="rounded-lg border p-4 font-medium">
          <FormattedMessage
            id="stay.deleted"
            values={{ date: intl.formatDate(stay.deletedAt, { dateStyle: "medium" }) }}
          />
        </p>
      )}
      <dl className="flex flex-col divide-y rounded-lg border px-4">
        <Detail label={<FormattedMessage id="stay.owner" />}>{stay.ownerDisplayName}</Detail>
        <Detail label={<FormattedMessage id="stay.nights" />} action={changeButton("nights")}>
          <FormattedMessage
            id="stays.dates"
            values={{
              arrival: formatPlainDate(intl, stay.arrival),
              departure: formatPlainDate(intl, stay.departure),
            }}
          />
        </Detail>
        <Detail
          label={<FormattedMessage id="stay.party-size" />}
          action={changeButton("party-size")}
        >
          <FormattedMessage id="stays.party-size" values={{ people: stay.partySize }} />
        </Detail>
        <Detail label={<FormattedMessage id="stay.status" />} action={changeButton("status")}>
          <FormattedMessage id={`stays.status.${stay.status}`} />
        </Detail>
        <Detail label={<FormattedMessage id="stay.sharing" />} action={changeButton("exclusive")}>
          <FormattedMessage id={stay.isExclusive ? "stays.exclusive" : "stay.shared"} />
        </Detail>
        <Detail label={<FormattedMessage id="stay.note" />} action={changeButton("note")}>
          {stay.note ?? <FormattedMessage id="stay.no-note" />}
        </Detail>
      </dl>
      {canDelete && (
        <div>
          <DeleteStay stay={stay} focusAfterwards={heading} />
        </div>
      )}
      <CommentThread
        source={stayComments(stayId)}
        isModerator={isAdministrator}
        readOnly={isDeleted}
      />
    </div>
  );
}

interface DetailProps {
  label: ReactNode;
  children: ReactNode;
  /** The button that changes it, if the user may. */
  action?: ReactNode;
}

function Detail({ label, children, action }: DetailProps) {
  return (
    <div className="flex flex-col gap-1 py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="flex items-start justify-between gap-3">
        <span className="min-w-0 break-words whitespace-pre-line">{children}</span>
        {action}
      </dd>
    </div>
  );
}
