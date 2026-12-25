import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { FormattedMessage } from "react-intl";

const WAKING_UP_AFTER_MS = 4_000;

/**
 * The loading state of a query. After a few seconds it says that the service is waking up
 * (ADR-0006). It goes by time rather than by failed attempts, because a cold start can also hold
 * the first attempt open. Errors that are not retried never get this far.
 */
export function Loading() {
  const [isWakingUp, setIsWakingUp] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsWakingUp(true);
    }, WAKING_UP_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);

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
