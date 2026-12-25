import { ApiError } from "@/api/api-error";
import { Button } from "@/components/ui/button";
import { errorMessageId } from "@/i18n/api-messages";
import { FormattedMessage } from "react-intl";

/** Shown in place of data that could not be loaded. */
export function ErrorState({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const traceId = error instanceof ApiError ? error.traceId : undefined;
  return (
    <div className="mx-auto flex max-w-md flex-col items-start gap-4 p-6">
      <div role="alert" className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">
          <FormattedMessage id="errors.title" />
        </h2>
        <p>
          <FormattedMessage id={errorMessageId(error)} />
        </p>
        {traceId !== undefined && (
          <p className="text-sm break-all text-muted-foreground">
            <FormattedMessage id="errors.reference" values={{ traceId }} />
          </p>
        )}
      </div>
      <Button onClick={onRetry}>
        <FormattedMessage id="errors.retry" />
      </Button>
    </div>
  );
}
