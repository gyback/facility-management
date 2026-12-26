import { Textarea } from "@/components/ui/input";
import { FormField } from "@/forms/form-field";
import type { ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useIntl } from "react-intl";
import type { CommentValues } from "./comment-values";

interface CommentBodyFieldProps {
  form: UseFormReturn<CommentValues>;
  label: ReactNode;
  /** While the text is being saved. */
  readOnly: boolean;
}

/** The text of a comment. The API checks its length. */
export function CommentBodyField({
  form: { register, formState },
  label,
  readOnly,
}: CommentBodyFieldProps) {
  const intl = useIntl();
  return (
    <FormField label={label} error={formState.errors.body?.message}>
      {(control) => (
        <Textarea
          readOnly={readOnly}
          {...control}
          {...register("body", {
            validate: (body) =>
              body.trim() !== "" || intl.formatMessage({ id: "validation.required" }),
          })}
        />
      )}
    </FormField>
  );
}
