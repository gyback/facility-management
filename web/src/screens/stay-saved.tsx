import type { Warning } from "@/api/client";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/components/use-page-title";
import { warningMessage } from "@/i18n/api-messages";
import { formatPlainDateRange, toRanges, type PlainDate } from "@/lib/plain-date";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { FormattedMessage, useIntl } from "react-intl";

interface StaySavedProps {
  facilityId: string;
  arrival: PlainDate;
  warnings: Warning[];
}

/** Says that the stay was saved, and what the API warned about. A warning is not a failure. */
export function StaySaved({ facilityId, arrival, warnings }: StaySavedProps) {
  const intl = useIntl();
  usePageTitle(intl.formatMessage({ id: "stay-saved.title" }));
  const heading = useRef<HTMLHeadingElement>(null);

  // The form that had the focus is gone. This also makes a screen reader read the heading.
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="mx-auto flex max-w-md flex-col items-start gap-5">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">
        <FormattedMessage id="stay-saved.title" />
      </h1>
      {warnings.map((warning) => (
        <div key={warning.code} className="flex w-full flex-col gap-2 rounded-lg border p-4">
          <p>{warningMessage(intl, warning)}</p>
          {/* A build older than the API can get a warning without nights. */}
          {"nights" in warning && (
            <ul className="list-disc pl-5">
              {toRanges(warning.nights).map(({ first, last }) => (
                <li key={first}>{formatPlainDateRange(intl, first, last)}</li>
              ))}
            </ul>
          )}
        </div>
      ))}
      <Button asChild>
        <Link to="/facilities/$facilityId" params={{ facilityId }} search={{ from: arrival }}>
          <FormattedMessage id="stay-saved.action" />
        </Link>
      </Button>
    </div>
  );
}
