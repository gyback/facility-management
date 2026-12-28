import type { ReactNode } from "react";

interface DetailProps {
  label: ReactNode;
  children: ReactNode;
  /** The button that changes it, if the user may. */
  action?: ReactNode;
}

/** A row in a `<dl>`: what something is, and the button that changes it. */
export function Detail({ label, children, action }: DetailProps) {
  return (
    <div className="flex flex-col gap-1 py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="flex items-start justify-between gap-3">
        <span className="min-w-0 break-words whitespace-pre-line">{children}</span>
        {action}
      </dd>
    </div>
  );
}
