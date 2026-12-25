import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/forms/form-field";
import { setServerErrors } from "@/forms/set-server-errors";
import { useDateRules } from "@/forms/use-date-rules";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { FormattedMessage, useIntl } from "react-intl";
import type { StayRange } from "./stay-range";

interface StayRangeFormProps {
  range: StayRange;
  /** Why the API refused the range, if it did. */
  error: Error | null;
  onChange: (range: StayRange) => void;
}

export function StayRangeForm({ range, error, onChange }: StayRangeFormProps) {
  const intl = useIntl();
  const { register, handleSubmit, setError, getValues, formState } = useForm<StayRange>({
    // Follows the URL, e.g. after the Back button.
    values: range,
  });
  const { required, after } = useDateRules();
  const { errors } = formState;

  useEffect(() => {
    if (error) setServerErrors(error, ["from", "to"], setError, intl);
  }, [error, setError, intl]);

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(onChange)(event)}
      className="grid grid-cols-2 items-start gap-3 sm:grid-cols-[1fr_1fr_auto]"
    >
      <FormField label={<FormattedMessage id="stays.range.from" />} error={errors.from?.message}>
        {(control) => (
          <Input
            type="date"
            max="9999-12-31"
            {...control}
            {...register("from", { ...required, deps: "to" })}
          />
        )}
      </FormField>
      <FormField label={<FormattedMessage id="stays.range.to" />} error={errors.to?.message}>
        {(control) => (
          <Input
            type="date"
            max="9999-12-31"
            {...control}
            {...register("to", { ...required, ...after(() => getValues("from")) })}
          />
        )}
      </FormField>
      <Button type="submit" variant="outline" className="col-span-2 sm:col-span-1 sm:mt-6.5">
        <FormattedMessage id="stays.range.action" />
      </Button>
    </form>
  );
}
