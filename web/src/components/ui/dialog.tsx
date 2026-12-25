import { cn } from "@/lib/utils";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { ComponentProps } from "react";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogClose = DialogPrimitive.Close;

/**
 * The backdrop is a plain element, not Radix's Overlay: that one locks scrolling with an inline
 * style sheet, which the Content Security Policy blocks (ADR-0021).
 */
function DialogContent({ className, ...props }: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <div className="fixed inset-0 z-50 flex overflow-y-auto overscroll-contain bg-black/50 p-4">
        <DialogPrimitive.Content
          data-slot="dialog-content"
          className={cn(
            "m-auto flex w-full max-w-md flex-col gap-5 rounded-lg border bg-background p-5 outline-none",
            className,
          )}
          {...props}
        />
      </div>
    </DialogPrimitive.Portal>
  );
}

function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-xl font-semibold break-words", className)}
      {...props}
    />
  );
}

function DialogDescription(props: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description data-slot="dialog-description" {...props} />;
}

export { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger };
