import { Button } from "@/components/ui/button";
import { FormattedMessage } from "react-intl";
import { ErrorDetails } from "./error-details";

/** Shown in place of data that could not be loaded. */
export function ErrorState({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-start gap-4 p-6">
      <div role="alert" className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">
          <FormattedMessage id="errors.title" />
        </h2>
        <ErrorDetails error={error} />
      </div>
      <Button onClick={onRetry}>
        <FormattedMessage id="errors.retry" />
      </Button>
    </div>
  );
}
