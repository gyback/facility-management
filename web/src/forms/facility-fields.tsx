import type { components } from "@/api/client";
import { Input } from "@/components/ui/input";
import type { UseFormReturn } from "react-hook-form";
import { FormattedMessage, useIntl } from "react-intl";
import { FormField } from "./form-field";

/** Named like the requests' properties, so the API's errors find their fields. */
export type FacilityValues = components["schemas"]["CreateFacilityRequest"];

export interface FacilityFieldProps {
  form: UseFormReturn<FacilityValues>;
}

export function FacilityNameField({ form: { register, formState } }: FacilityFieldProps) {
  const intl = useIntl();
  return (
    <FormField
      label={<FormattedMessage id="facility-fields.name" />}
      error={formState.errors.name?.message}
    >
      {(control) => (
        <Input
          autoComplete="off"
          {...control}
          {...register("name", {
            validate: (name) =>
              name.trim() !== "" || intl.formatMessage({ id: "validation.required" }),
          })}
        />
      )}
    </FormField>
  );
}

export function FacilityCapacityField({ form: { register, formState } }: FacilityFieldProps) {
  const intl = useIntl();
  return (
    <FormField
      label={<FormattedMessage id="facility-fields.capacity" />}
      error={formState.errors.capacity?.message}
    >
      {(control) => (
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          {...control}
          {...register("capacity", {
            required: intl.formatMessage({ id: "validation.required" }),
            valueAsNumber: true,
            validate: (capacity) =>
              Number.isInteger(capacity) || intl.formatMessage({ id: "forms.whole-number" }),
          })}
        />
      )}
    </FormField>
  );
}
