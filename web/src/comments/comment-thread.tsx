import { useApi } from "@/api/api-context";
import { ApiError } from "@/api/api-error";
import { currentUserQuery } from "@/api/queries";
import { useCommand } from "@/api/use-command";
import { ErrorDetails } from "@/components/error-details";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { ReloadError } from "@/components/reload-error";
import { Saving } from "@/components/saving";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { FormattedMessage, useIntl } from "react-intl";
import { CommentBodyField } from "./comment-body-field";
import { CommentItem } from "./comment-item";
import { commentsKey, commentsQuery, type CommentSource } from "./comment-source";
import { setCommentErrors, type CommentValues } from "./comment-values";
import { useRefreshThread } from "./use-refresh-thread";

interface CommentThreadProps {
  source: CommentSource;
  /** Whether the user may delete the comments of others. Each feature decides who may. */
  isModerator: boolean;
  /** What the comments are about is deleted, and the thread with it (ADR-0016). */
  readOnly: boolean;
}

/** A conversation about something, such as a stay. The same for every feature (ADR-0013). */
export function CommentThread({ source, isModerator, readOnly }: CommentThreadProps) {
  const api = useApi();
  const titleId = useId();
  const thread = useQuery(commentsQuery(api, source));
  const { data: comments, error } = thread;
  const userId = useQuery(currentUserQuery(api)).data?.userId;
  const refresh = useRefreshThread(source);
  const heading = useRef<HTMLHeadingElement>(null);
  const status = useRef<HTMLDivElement>(null);
  // What the last command did. The number tells two notices with the same text apart.
  const [notice, setNotice] = useState({ number: 0, text: "" });
  const showNotice = (text: string) => {
    setNotice(({ number }) => ({ number: number + 1, text }));
  };

  // Someone who may no longer read the thread must not keep seeing it.
  const isGone = error instanceof ApiError && error.code === "not-found";

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <h2 ref={heading} id={titleId} tabIndex={-1} className="text-lg font-semibold outline-none">
        <FormattedMessage id="comments.title" />
      </h2>
      {error && (isGone || !comments) ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : !comments ? (
        <Loading />
      ) : (
        <>
          {comments.length === 0 ? (
            // Not known after a failed reload. The user may just have posted the first one.
            !error && (
              <p>
                <FormattedMessage id="comments.empty" />
              </p>
            )
          ) : (
            <ol className="flex flex-col gap-3">
              {comments.map((comment) => {
                // These decide only what to show. The API decides what is allowed.
                const isAuthor = comment.authorId === userId;
                return (
                  <CommentItem
                    key={comment.id}
                    source={source}
                    comment={comment}
                    isAuthor={isAuthor}
                    canEdit={!readOnly && isAuthor}
                    canDelete={!readOnly && (isAuthor || isModerator)}
                    onDone={showNotice}
                  />
                );
              })}
            </ol>
          )}
          <ReloadError queries={[thread]} onRetry={refresh} focusAfterwards={heading} />
          {/* Always there, and with aria-live, which keeps it readable while a dialog hides the
              rest of the page. Otherwise a screen reader could miss the text. */}
          <div ref={status} role="status" aria-live="polite" tabIndex={-1} className="outline-none">
            {/* A new element each time, or a screen reader would not read the same text again. */}
            {notice.text !== "" && <p key={notice.number}>{notice.text}</p>}
          </div>
          {!readOnly && (
            <PostComment
              source={source}
              onPost={() => {
                showNotice("");
              }}
              onPosted={(text) => {
                showNotice(text);
                // Between the new comment and the form. The form itself would open the keyboard of
                // a phone again.
                status.current?.focus();
              }}
            />
          )}
        </>
      )}
    </section>
  );
}

interface PostCommentProps {
  source: CommentSource;
  /** Called when a comment is sent, before it is known whether it is posted. */
  onPost: () => void;
  onPosted: (notice: string) => void;
}

function PostComment({ source, onPost, onPosted }: PostCommentProps) {
  const intl = useIntl();
  const form = useForm<CommentValues>({ defaultValues: { body: "" } });
  // What went wrong that the field does not show.
  const [formError, setFormError] = useState<Error | null>(null);

  const postComment = useCommand({
    send: (api, { body }: CommentValues) => source.post(api, body),
    invalidates: [commentsKey(source)],
  });

  const post = (values: CommentValues) => {
    setFormError(null);
    onPost();
    postComment.run(values, {
      onSuccess: () => {
        form.reset();
        onPosted(intl.formatMessage({ id: "post-comment.done" }));
      },
      onError: (error) => {
        if (!setCommentErrors(error, form.setError, intl)) setFormError(error);
      },
    });
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void form.handleSubmit(post)(event)}
      className="flex flex-col gap-4"
    >
      <CommentBodyField
        form={form}
        label={<FormattedMessage id="post-comment.body" />}
        readOnly={postComment.isPending}
      />
      {formError && (
        <div role="alert" className="flex flex-col gap-1 text-destructive">
          <ErrorDetails error={formError} />
        </div>
      )}
      <Button type="submit" disabled={postComment.isPending} className="self-start">
        <FormattedMessage id="post-comment.action" />
      </Button>
      {postComment.isPending && <Saving />}
    </form>
  );
}
