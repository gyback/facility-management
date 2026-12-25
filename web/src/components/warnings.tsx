import type { Warning } from "@/api/client";
import { warningMessage } from "@/i18n/api-messages";
import { useIntl } from "react-intl";
import { NightRanges } from "./night-ranges";

/** What the API warned about when it ran a command. A warning is not a failure. */
export function Warnings({ warnings }: { warnings: readonly Warning[] }) {
  const intl = useIntl();
  return warnings.map((warning) => (
    <div key={warning.code} className="flex w-full flex-col gap-2 rounded-lg border p-4">
      <p>{warningMessage(intl, warning)}</p>
      {/* A build older than the API can get a warning without nights. */}
      {"nights" in warning && <NightRanges nights={warning.nights} />}
    </div>
  ));
}
