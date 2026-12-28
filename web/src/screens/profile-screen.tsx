import { useApi } from "@/api/api-context";
import { currentUserQuery } from "@/api/queries";
import { Detail } from "@/components/detail";
import { Loading } from "@/components/loading";
import { ReloadError } from "@/components/reload-error";
import { usePageTitle } from "@/components/use-page-title";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { ChangeDisplayName } from "./change-display-name";

/** What the others see of the user, who changes it here. */
export function ProfileScreen() {
  usePageTitle(useIntl().formatMessage({ id: "profile.title" }));
  const user = useQuery(currentUserQuery(useApi()));
  const heading = useRef<HTMLHeadingElement>(null);
  // How many changes were saved, which tells their notices apart.
  const [saved, setSaved] = useState(0);

  // AppLayout has loaded the user, and shows this screen only to someone registered.
  if (!user.data) return <Loading />;
  const displayName = user.data.displayName ?? "";

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5">
      <div className="flex flex-col gap-1">
        <Link to="/facilities" className="self-start text-sm underline underline-offset-4">
          <FormattedMessage id="profile.back" />
        </Link>
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">
          <FormattedMessage id="profile.title" />
        </h1>
        {/* Always there, and with aria-live, which keeps it readable while a dialog hides the rest
            of the page. Otherwise a screen reader could miss the text. */}
        <div role="status" aria-live="polite">
          {saved > 0 && (
            // A new element each time, or a screen reader would not read the same text again.
            <p key={saved}>
              <FormattedMessage id="change-display-name.done" />
            </p>
          )}
        </div>
      </div>
      <ReloadError queries={[user]} focusAfterwards={heading} />
      <dl className="flex flex-col divide-y rounded-lg border px-4">
        <Detail
          label={<FormattedMessage id="profile.display-name" />}
          action={
            <ChangeDisplayName
              displayName={displayName}
              focusAfterwards={heading}
              onSaved={() => {
                setSaved((count) => count + 1);
              }}
            />
          }
        >
          {displayName}
        </Detail>
      </dl>
    </div>
  );
}
