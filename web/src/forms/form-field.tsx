import { useId, type ReactNode } from "react";

interface ControlProps {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
}

interface FormFieldProps {
  label: ReactNode;
  /** Help that stays visible below the control. */
  hint?: ReactNode;
  /** The translated error, from the browser's own check or from the API. */
  error: string | undefined;
  /** Renders the control, which must pass these props on to its element. */
  children: (control: ControlProps) => ReactNode;
}

/** A control with its label above it and its error below it. */
export function FormField({ label, hint, error, children }: FormFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const hasError = error !== undefined;
  const hasHint = hint !== undefined;
  const describedBy = [hasError && errorId, hasHint && hintId].filter(Boolean).join(" ");
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": hasError,
        "aria-describedby": describedBy || undefined,
      })}
      {hasError && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
      {hasHint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
