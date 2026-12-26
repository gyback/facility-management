import type { Warning } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useFocusOnMount } from "@/components/use-focus-on-mount";
import { usePageTitle } from "@/components/use-page-title";
import { Warnings } from "@/components/warnings";
import type { PlainDate } from "@/lib/plain-date";
import { Link } from "@tanstack/react-router";
import { FormattedMessage, useIntl } from "react-intl";

interface StaySavedProps {
  facilityId: string;
  arrival: PlainDate;
  warnings: Warning[];
}

/** Says that the stay was saved, and what the API warned about. */
export function StaySaved({ facilityId, arrival, warnings }: StaySavedProps) {
  const intl = useIntl();
  usePageTitle(intl.formatMessage({ id: "stay-saved.title" }));
  // The form that had the focus is gone.
  const heading = useFocusOnMount<HTMLHeadingElement>();

  return (
    <div className="mx-auto flex max-w-md flex-col items-start gap-5">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">
        <FormattedMessage id="stay-saved.title" />
      </h1>
      <Warnings warnings={warnings} />
      <Button asChild>
        <Link to="/facilities/$facilityId" params={{ facilityId }} search={{ from: arrival }}>
          <FormattedMessage id="stay-saved.action" />
        </Link>
      </Button>
    </div>
  );
}
