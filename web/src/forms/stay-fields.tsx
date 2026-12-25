import { Input, Textarea } from "@/components/ui/input";
import { FormattedMessage, useIntl } from "react-intl";
import { FormField } from "./form-field";
import type { StayFieldProps, StayValues } from "./stay-values";
import { useDateRules } from "./use-date-rules";

const statuses = ["tentative", "confirmed"] as const satisfies StayValues["status"][];

export function NightsFields({ form: { register, getValues, formState } }: StayFieldProps) {
  const { errors } = formState;
  const { required, after } = useDateRules();
  return (
    // Below each other where a date would not fit in half the width.
    <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] items-start gap-3">
      <FormField
        label={<FormattedMessage id="stay-fields.arrival" />}
        error={errors.arrival?.message}
      >
        {(control) => (
          <Input
            type="date"
            max="9999-12-31"
            {...control}
            {...register("arrival", { ...required, deps: "departure" })}
          />
        )}
      </FormField>
      <FormField
        label={<FormattedMessage id="stay-fields.departure" />}
        error={errors.departure?.message}
      >
        {(control) => (
          <Input
            type="date"
            max="9999-12-31"
            {...control}
            {...register("departure", {
              ...required,
              ...after(() => getValues("arrival")),
              deps: "arrival",
            })}
          />
        )}
      </FormField>
    </div>
  );
}

export function PartySizeField({ form: { register, formState } }: StayFieldProps) {
  const intl = useIntl();
  const { required } = useDateRules();
  return (
    <FormField
      label={<FormattedMessage id="stay-fields.party-size" />}
      error={formState.errors.partySize?.message}
    >
      {(control) => (
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          {...control}
          {...register("partySize", {
            ...required,
            valueAsNumber: true,
            validate: (people) =>
              Number.isInteger(people) || intl.formatMessage({ id: "stay-fields.whole-number" }),
          })}
        />
      )}
    </FormField>
  );
}

export function StatusField({ form: { register, formState } }: StayFieldProps) {
  const { errors } = formState;
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-medium">
        <FormattedMessage id="stay-fields.status" />
      </legend>
      {statuses.map((status) => (
        <label key={status} className="flex min-h-9 items-center gap-3">
          <input
            type="radio"
            value={status}
            className="size-5 accent-primary"
            {...register("status")}
          />
          <FormattedMessage id={`stays.status.${status}`} />
        </label>
      ))}
      {errors.status && <p className="text-sm text-destructive">{errors.status.message}</p>}
    </fieldset>
  );
}

export function ExclusiveField({ form: { register } }: StayFieldProps) {
  return (
    <label className="flex min-h-9 items-center gap-3">
      <input
        type="checkbox"
        className="size-5 shrink-0 accent-primary"
        {...register("isExclusive", { deps: "arrival" })}
      />
      <FormattedMessage id="stay-fields.exclusive" />
    </label>
  );
}

export function NoteField({ form: { register, formState } }: StayFieldProps) {
  return (
    <FormField
      label={<FormattedMessage id="stay-fields.note" />}
      error={formState.errors.note?.message}
    >
      {(control) => <Textarea {...control} {...register("note")} />}
    </FormField>
  );
}
