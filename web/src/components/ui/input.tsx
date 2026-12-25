import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";

const inputClasses =
  "w-full min-w-0 rounded-md border border-input bg-background px-3 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring aria-invalid:border-destructive";

function Input({ className, ...props }: ComponentProps<"input">) {
  return <input data-slot="input" className={cn(inputClasses, "h-11", className)} {...props} />;
}

function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(inputClasses, "min-h-24 py-2", className)}
      {...props}
    />
  );
}

export { Input, Textarea };
