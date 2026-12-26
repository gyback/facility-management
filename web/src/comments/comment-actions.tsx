import { useApi } from "@/api/api-context";
import { useCommand } from "@/api/use-command";
import { ActionDialog } from "@/components/action-dialog";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import type { RefObject } from "react";
import { useForm } from "react-hook-form";
import { FormattedMessage, useIntl } from "react-intl";
import { CommentBodyField } from "./comment-body-field";
import { commentsKey, commentsQuery, type Comment, type CommentSource } from "./comment-source";
import { setCommentErrors, type CommentValues } from "./comment-values";
import { useRefreshThread } from "./use-refresh-thread";

interface CommentActionProps {
  source: CommentSource;
  comment: Comment;
  /** Whether the user wrote the comment. */
  isAuthor: boolean;
  /** Tells the comment apart from the others, for the button's label. */
  names: { name: string; date: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gets the focus once a command has run. */
  focusAfterwards: RefObject<HTMLElement | null>;
  /** Called with what to tell the user. */
  onDone: (notice: string) => void;
}

export function EditComment({
  source,
  comment: { id, body },
  names,
  open,
  onOpenChange,
  focusAfterwards,
  onDone,
}: CommentActionProps) {
  const intl = useIntl();
  const api = useApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshThread(source);
  const saved = { body: body ?? "" };
  const form = useForm<CommentValues>({ defaultValues: saved });

  const editComment = useCommand({
    send: (api, values: CommentValues) => source.edit(api, id, values.body),
    invalidates: [commentsKey(source)],
  });

  const save = (values: CommentValues) => {
    editComment.run(values, {
      onSuccess: () => {
        // The thread is being loaded again. Until then the old text would be on the screen, and in
        // the dialog if it is opened again, where saving would put it back.
        queryClient.setQueryData(commentsQuery(api, source).queryKey, (old) =>
          old?.map((comment) =>
            comment.id === id && !comment.isDeleted
              ? { ...comment, body: values.body.trim() }
              : comment,
          ),
        );
        onOpenChange(false);
        onDone(intl.formatMessage({ id: "edit-comment.done" }));
      },
      onError: (error) => {
        // The dialog shows the command's error, unless the field already does.
        if (setCommentErrors(error, form.setError, intl)) editComment.reset();
      },
    });
  };

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(saved);
        onOpenChange(next);
      }}
      trigger={
        <Button
          variant="outline"
          size="sm"
          aria-label={intl.formatMessage({ id: "edit-comment.open-label" }, names)}
        >
          <FormattedMessage id="edit-comment.open" />
        </Button>
      }
      title={<FormattedMessage id="edit-comment.title" />}
      description={<FormattedMessage id="edit-comment.description" />}
      action={<FormattedMessage id="edit-comment.action" />}
      onAction={() => void form.handleSubmit(save)()}
      command={editComment}
      onClosedAfterError={refresh}
      focusAfterwards={focusAfterwards}
    >
      <CommentBodyField
        form={form}
        label={<FormattedMessage id="edit-comment.body" />}
        readOnly={editComment.isPending}
      />
    </ActionDialog>
  );
}

export function DeleteComment({
  source,
  comment: { id },
  isAuthor,
  names,
  open,
  onOpenChange,
  focusAfterwards,
  onDone,
}: CommentActionProps) {
  const intl = useIntl();
  const api = useApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshThread(source);

  const deleteComment = useCommand({
    send: (api) => source.delete(api, id),
    invalidates: [commentsKey(source)],
  });

  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      trigger={
        <Button
          variant="outline"
          size="sm"
          aria-label={intl.formatMessage({ id: "delete-comment.open-label" }, names)}
        >
          <FormattedMessage id="delete-comment.open" />
        </Button>
      }
      title={<FormattedMessage id="delete-comment.title" />}
      description={<FormattedMessage id="delete-comment.description" />}
      action={<FormattedMessage id="delete-comment.action" />}
      onAction={() => {
        deleteComment.run(undefined, {
          onSuccess: () => {
            // The thread is being loaded again. Until then the text would still be on the screen,
            // and its versions, if they are open, would say that they can't be loaded.
            queryClient.setQueryData(commentsQuery(api, source).queryKey, (old) =>
              old?.map((comment) =>
                comment.id === id && !comment.isDeleted
                  ? {
                      ...comment,
                      body: null,
                      editedAt: null,
                      isDeleted: true,
                      removedByModerator: !isAuthor,
                    }
                  : comment,
              ),
            );
            onOpenChange(false);
            onDone(intl.formatMessage({ id: "delete-comment.done" }));
          },
        });
      }}
      command={deleteComment}
      onClosedAfterError={refresh}
      focusAfterwards={focusAfterwards}
    />
  );
}
