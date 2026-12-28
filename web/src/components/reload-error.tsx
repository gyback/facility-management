import { Button } from "@/components/ui/button";
import type { UseQueryResult } from "@tanstack/react-query";
import { useEffect, useRef, useState, type RefObject } from "react";
import { FormattedMessage } from "react-intl";
import { ErrorDetails } from "./error-details";
import { useWakingUp } from "./use-waking-up";

type Query = Pick<
  UseQueryResult,
  "data" | "error" | "errorUpdatedAt" | "errorUpdateCount" | "isFetching" | "refetch"
>;

interface ReloadErrorProps {
  /** The queries whose data is on the screen. */
  queries: readonly Query[];
  /** Loads the data again. Refetches the queries unless told otherwise. */
  onRetry?: () => void;
  /** Gets the focus when trying again worked, because the button that had it is then gone. */
  focusAfterwards: RefObject<HTMLElement | null>;
}

/**
 * Says that data on the screen could not be loaded again, next to that data. `ErrorState` is for
 * when there is no data. Render it also when nothing failed: a screen reader could miss the text if
 * the element that announces it were new.
 *
 * It shows every failure, also of a reload that the user did not ask for. Those are rare, because
 * what a cold start explains has been retried for a minute by then.
 */
export function ReloadError({ queries, onRetry, focusAfterwards }: ReloadErrorProps) {
  // How often the queries had failed when the user last tried again. Once they fail again, that is
  // over, and later reloads are not the user's.
  const [retriedAfter, setRetriedAfter] = useState<number | null>(null);
  const failures = queries.reduce((sum, { errorUpdateCount }) => sum + errorUpdateCount, 0);
  const isRetrying = retriedAfter === failures && queries.some(({ isFetching }) => isFetching);
  const shouldMoveFocus = useRef(false);
  // A query keeps its error while it loads again, so the message stays until that has worked.
  const failed = queries.find(({ data, error }) => error !== null && data !== undefined);
  const hasFailed = failed !== undefined;

  useEffect(() => {
    shouldMoveFocus.current = false;
  }, [failures]);

  useEffect(() => {
    if (hasFailed || !shouldMoveFocus.current) return;
    shouldMoveFocus.current = false;
    // Not if the user has gone on to something else in the meantime, such as writing.
    if (document.activeElement === document.body) focusAfterwards.current?.focus();
  }, [hasFailed, focusAfterwards]);

  const retry = () => {
    setRetriedAfter(failures);
    shouldMoveFocus.current = true;
    if (onRetry) onRetry();
    else for (const query of queries) void query.refetch();
  };

  return (
    // Out of the flow while it is empty, or it would add a gap to the layout around it.
    <div
      className={hasFailed ? "flex flex-col items-start gap-3 rounded-lg border p-4" : "absolute"}
    >
      {/* With aria-live, which keeps it readable while a dialog hides the rest of the page. */}
      <div role="status" aria-live="polite" className="flex flex-col gap-2">
        {failed?.error && (
          <>
            {/* A new element each time, or a screen reader would not read the same text again. */}
            <div key={failed.errorUpdatedAt} className="flex flex-col gap-1">
              <p className="font-medium">
                <FormattedMessage id="errors.reload" />
              </p>
              <ErrorDetails error={failed.error} />
            </div>
            {isRetrying && <Retrying />}
          </>
        )}
      </div>
      {hasFailed && (
        <Button variant="outline" onClick={retry}>
          <FormattedMessage id="errors.retry" />
        </Button>
      )}
    </div>
  );
}

function Retrying() {
  const isWakingUp = useWakingUp();
  return (
    <p className="text-sm text-muted-foreground">
      <FormattedMessage id={isWakingUp ? "loading.waking-up" : "loading.default"} />
    </p>
  );
}
