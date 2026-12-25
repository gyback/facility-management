import { ApiError } from "@/api/api-error";
import { errorMessageId } from "@/i18n/api-messages";
import { FormattedMessage } from "react-intl";

/** What went wrong, in the user's language, and the reference to report it with. */
export function ErrorDetails({ error }: { error: Error }) {
  const traceId = error instanceof ApiError ? error.traceId : undefined;
  return (
    <>
      <p>
        <FormattedMessage id={errorMessageId(error)} />
      </p>
      {traceId !== undefined && (
        <p className="text-sm break-all text-muted-foreground">
          <FormattedMessage id="errors.reference" values={{ traceId }} />
        </p>
      )}
    </>
  );
}
