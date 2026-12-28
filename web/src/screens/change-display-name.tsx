import { dataOf, type components } from "@/api/client";
import { currentUserKey, userNameKeys } from "@/api/queries";
import { useCommand } from "@/api/use-command";
import { ActionDialog } from "@/components/action-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/forms/form-field";
import { setServerErrors } from "@/forms/set-server-errors";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type RefObject } from "react";
import { useForm } from "react-hook-form";
import { FormattedMessage, useIntl } from "react-intl";

type CurrentUser = components["schemas"]["CurrentUserResponse"];
/** Named like the request's property, so the API's errors find the field. */
type Values = components["schemas"]["UpdateCurrentUserRequest"];

interface ChangeDisplayNameProps {
  displayName: string;
  /** Gets the focus once the command has run. */
  focusAfterwards: RefObject<HTMLElement | null>;
  onSaved: () => void;
}

export function ChangeDisplayName({
  displayName: current,
  focusAfterwards,
  onSaved,
}: ChangeDisplayNameProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const { register, handleSubmit, reset, setError, formState } = useForm<Values>({
    defaultValues: { displayName: current },
  });

  const changeName = useCommand({
    send: (api, body: Values) => dataOf(api.PUT("/users/me", { body })),
    invalidates: userNameKeys,
  });

  const save = (values: Values) => {
    const displayName = values.displayName.trim();
    changeName.run(
      { displayName },
      {
        onSuccess: () => {
          // The user is being loaded again. Until then the old name would be on the screen.
          queryClient.setQueryData<CurrentUser>(
            currentUserKey,
            (old) => old && { ...old, displayName },
          );
          setOpen(false);
          onSaved();
        },
        onError: (error) => {
          // The dialog shows the command's error, unless the field already does.
          if (setServerErrors(error, ["displayName"], setError, intl)) changeName.reset();
        },
      },
    );
  };

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset({ displayName: current });
        setOpen(next);
      }}
      trigger={
        <Button
          variant="outline"
          size="sm"
          aria-label={intl.formatMessage({ id: "change-display-name.title" })}
        >
          <FormattedMessage id="change-display-name.open" />
        </Button>
      }
      title={<FormattedMessage id="change-display-name.title" />}
      description={<FormattedMessage id="change-display-name.description" />}
      action={<FormattedMessage id="change-display-name.action" />}
      onAction={() => void handleSubmit(save)()}
      command={changeName}
      onClosedAfterError={() => void queryClient.invalidateQueries({ queryKey: currentUserKey })}
      focusAfterwards={focusAfterwards}
    >
      <FormField
        label={<FormattedMessage id="profile.display-name" />}
        error={formState.errors.displayName?.message}
      >
        {(control) => (
          <Input
            autoComplete="name"
            {...control}
            {...register("displayName", {
              validate: (name) =>
                name.trim() !== "" || intl.formatMessage({ id: "validation.required" }),
            })}
          />
        )}
      </FormField>
    </ActionDialog>
  );
}
