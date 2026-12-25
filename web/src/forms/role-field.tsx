import type { components } from "@/api/client";
import { cn } from "@/lib/utils";
import { useId } from "react";
import { FormattedMessage } from "react-intl";

export type FacilityRole = components["schemas"]["FacilityRole"];

const roles = ["member", "owner", "administrator"] as const satisfies FacilityRole[];

interface RoleFieldProps {
  value: FacilityRole;
  onChange: (role: FacilityRole) => void;
  disabled: boolean;
  /** For when a heading already says it. A screen reader still reads the legend. */
  hideLegend?: boolean;
}

/** A choice between the roles, with what each of them can do. */
export function RoleField({ value, onChange, disabled, hideLegend = false }: RoleFieldProps) {
  const id = useId();
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-3">
      <legend className={cn("mb-2 text-sm font-medium", hideLegend && "sr-only")}>
        <FormattedMessage id="roles.title" />
      </legend>
      {roles.map((role) => (
        <label key={role} className="flex items-start gap-3">
          <input
            type="radio"
            name={id}
            value={role}
            checked={role === value}
            onChange={() => {
              onChange(role);
            }}
            aria-labelledby={`${id}-${role}`}
            aria-describedby={`${id}-${role}-description`}
            className="mt-0.5 size-5 shrink-0 accent-primary"
          />
          <span className="flex min-w-0 flex-col">
            <span id={`${id}-${role}`}>
              <FormattedMessage id={`roles.${role}`} />
            </span>
            <span id={`${id}-${role}-description`} className="text-sm text-muted-foreground">
              <FormattedMessage id={`roles.${role}.description`} />
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
