import { LoaderCircle } from "lucide-react";
import { FormattedMessage } from "react-intl";
import { useWakingUp } from "./use-waking-up";

/**
 * The loading state of a query. After a few seconds it says that the service is waking up.
 * Errors that are not retried never get this far.
 */
export function Loading() {
  const isWakingUp = useWakingUp();
  return (
    <div
      role="status"
      className="mx-auto flex max-w-md flex-col items-center gap-4 p-10 text-center text-muted-foreground"
    >
      <LoaderCircle aria-hidden className="size-8 motion-safe:animate-spin" />
      <p>
        <FormattedMessage id={isWakingUp ? "loading.waking-up" : "loading.default"} />
      </p>
    </div>
  );
}
