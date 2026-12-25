import { ErrorState } from "@/components/error-state";
import type { ErrorComponentProps } from "@tanstack/react-router";

/**
 * Shown in place of a screen that threw while rendering, instead of the router's own page, which
 * is not translated and can show the exception.
 */
export function CrashScreen({ error }: ErrorComponentProps) {
  return (
    <ErrorState
      error={error instanceof Error ? error : new Error(String(error))}
      onRetry={() => {
        window.location.reload();
      }}
    />
  );
}
