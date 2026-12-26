import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { FormattedMessage } from "react-intl";
import { ErrorDetails } from "./error-details";
import { Saving } from "./saving";

interface ActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The button that opens the dialog. */
  trigger: ReactNode;
  title: ReactNode;
  /** What the action does. A screen reader reads it when the dialog opens. */
  description?: ReactNode;
  /** Any fields the action needs. */
  children?: ReactNode;
  /** An extra confirmation: the action is available only once this is ticked. */
  acknowledgement?: ReactNode;
  action: ReactNode;
  onAction: () => void;
  /** What `useCommand` returns for the action. */
  command: { isPending: boolean; isSuccess: boolean; error: Error | null; reset: () => void };
  /** Called when the dialog closes after the command failed, e.g. to load what has changed. */
  onClosedAfterError: () => void;
  /** Gets the focus once the command has run, or if the trigger is gone when the dialog closes. */
  focusAfterwards: RefObject<HTMLElement | null>;
}

/** Asks before running a command, and shows why it failed. */
export function ActionDialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  command,
  onClosedAfterError,
  focusAfterwards,
  ...body
}: ActionDialogProps) {
  const { isPending, isSuccess, error, reset } = command;
  const triggerRef = useRef<HTMLButtonElement>(null);

  const change = (next: boolean) => {
    // Closing would not stop the command, and would hide its outcome.
    if (isPending) return;
    if (next) reset();
    else if (error) onClosedAfterError();
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger ref={triggerRef} asChild>
        {trigger}
      </DialogTrigger>
      <DialogContent
        {...(description === undefined && { "aria-describedby": undefined })}
        onInteractOutside={(event) => {
          event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          if (!isSuccess && !error && triggerRef.current) return;
          event.preventDefault();
          focusAfterwards.current?.focus();
        }}
      >
        <DialogTitle>{title}</DialogTitle>
        {description !== undefined && <DialogDescription>{description}</DialogDescription>}
        <Body error={error} isPending={isPending} {...body} />
      </DialogContent>
    </Dialog>
  );
}

type BodyProps = Pick<ActionDialogProps, "children" | "acknowledgement" | "action" | "onAction"> & {
  error: Error | null;
  isPending: boolean;
};

/** Mounted only while the dialog is open, so every time starts without the tick. */
function Body({ children, acknowledgement, action, onAction, error, isPending }: BodyProps) {
  const id = useId();
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const needsTick = acknowledgement !== undefined && !isAcknowledged;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onAction();
      }}
      className="flex flex-col gap-5"
    >
      {children}
      {acknowledgement !== undefined && (
        <label htmlFor={id} className="flex min-h-9 items-center gap-3">
          <input
            id={id}
            type="checkbox"
            checked={isAcknowledged}
            onChange={(event) => {
              setIsAcknowledged(event.target.checked);
            }}
            className="size-5 shrink-0 accent-primary"
          />
          {acknowledgement}
        </label>
      )}
      {error && (
        <div role="alert" className="flex flex-col gap-1 text-destructive">
          <ErrorDetails error={error} />
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <DialogClose asChild>
          <Button variant="outline" disabled={isPending}>
            <FormattedMessage id="dialog.cancel" />
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isPending || needsTick}>
          {action}
        </Button>
      </div>
      {isPending && <Saving />}
    </form>
  );
}
