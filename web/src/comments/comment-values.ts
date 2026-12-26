import { setServerErrors } from "@/forms/set-server-errors";
import type { UseFormSetError } from "react-hook-form";
import type { IntlShape } from "react-intl";

/** Named like the requests' property, so the API's errors find the field. */
export interface CommentValues {
  body: string;
}

/** Puts what the API refused on the field. Returns false if the form has to show the error. */
export function setCommentErrors(
  error: Error,
  setError: UseFormSetError<CommentValues>,
  intl: IntlShape,
): boolean {
  return setServerErrors(error, ["body"], setError, intl);
}
