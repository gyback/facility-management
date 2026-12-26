import { useApi } from "@/api/api-context";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { DeleteComment, EditComment } from "./comment-actions";
import { commentVersionsQuery, type Comment, type CommentSource } from "./comment-source";
import { useRefreshThread } from "./use-refresh-thread";

const dateAndTime = { dateStyle: "medium", timeStyle: "short" } as const;

interface CommentItemProps {
  source: CommentSource;
  comment: Comment;
  isAuthor: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onDone: (notice: string) => void;
}

/** One comment, or the placeholder that is left of it once it is deleted (ADR-0016). */
export function CommentItem({
  source,
  comment,
  isAuthor,
  canEdit,
  canDelete,
  onDone,
}: CommentItemProps) {
  const intl = useIntl();
  const item = useRef<HTMLLIElement>(null);
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const { authorDisplayName: name, postedAt, editedAt, isDeleted } = comment;
  const names = { name, date: intl.formatDate(postedAt, dateAndTime) };

  // An open dialog stays, also if the thread is loaded again meanwhile and the comment turns out to
  // be deleted. Otherwise what the user is writing would disappear without a word.
  const has = (action: "edit" | "delete", isAllowed: boolean) =>
    dialog === action || (isAllowed && !isDeleted);
  const actionProps = (action: "edit" | "delete") => ({
    source,
    comment,
    isAuthor,
    names,
    open: dialog === action,
    onOpenChange: (open: boolean) => {
      setDialog(open ? action : null);
    },
    onDone,
  });

  return (
    <li
      ref={item}
      tabIndex={-1}
      className="flex flex-col gap-2 rounded-lg border p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      <div>
        <p className="font-medium break-words">{name}</p>
        <p className="text-sm text-muted-foreground">
          <time dateTime={postedAt}>{names.date}</time>
        </p>
      </div>
      {isDeleted ? (
        <p className="text-muted-foreground italic">
          <FormattedMessage
            id={comment.removedByModerator ? "comments.removed" : "comments.deleted"}
          />
        </p>
      ) : (
        <>
          {/* Plain text: never rendered as HTML or Markdown (ADR-0016). */}
          <p className="break-words whitespace-pre-line">{comment.body}</p>
          {editedAt !== null && (
            <Versions source={source} commentId={comment.id} names={names} editedAt={editedAt} />
          )}
        </>
      )}
      {(has("edit", canEdit) || has("delete", canDelete)) && (
        <div className="flex flex-wrap gap-2">
          {has("edit", canEdit) && <EditComment {...actionProps("edit")} focusAfterwards={item} />}
          {has("delete", canDelete) && (
            <DeleteComment {...actionProps("delete")} focusAfterwards={item} />
          )}
        </div>
      )}
    </li>
  );
}

interface VersionsProps {
  source: CommentSource;
  commentId: string;
  names: { name: string; date: string };
  editedAt: string;
}

/** Says that a comment was edited, and shows what it said before. */
function Versions({ source, commentId, names, editedAt }: VersionsProps) {
  const intl = useIntl();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3">
        <p className="text-sm text-muted-foreground">
          <FormattedMessage
            id="comments.edited"
            values={{ date: intl.formatDate(editedAt, dateAndTime) }}
          />
        </p>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={isOpen}
          aria-controls={isOpen ? id : undefined}
          aria-label={intl.formatMessage({ id: "comments.versions-label" }, names)}
          onClick={() => {
            setIsOpen(!isOpen);
          }}
        >
          <FormattedMessage id="comments.versions" />
        </Button>
      </div>
      {isOpen && (
        <div id={id}>
          <VersionList source={source} commentId={commentId} />
        </div>
      )}
    </div>
  );
}

function VersionList({ source, commentId }: Pick<VersionsProps, "source" | "commentId">) {
  const intl = useIntl();
  const { data, error } = useQuery(commentVersionsQuery(useApi(), source, commentId));
  const refresh = useRefreshThread(source);
  // Also with versions on the screen: the comment may be deleted, and then they are not for
  // everyone any more.
  if (error) return <ErrorState error={error} onRetry={refresh} />;
  if (!data) return <Loading />;
  return (
    <ol className="flex flex-col gap-3 border-l-2 pl-3">
      {data.map(({ body, writtenAt }, index) => (
        <li key={writtenAt}>
          <p className="text-sm text-muted-foreground">
            <FormattedMessage
              id={index === 0 ? "comments.current-version" : "comments.earlier-version"}
              values={{ date: intl.formatDate(writtenAt, dateAndTime) }}
            />
          </p>
          <p className="break-words whitespace-pre-line">{body}</p>
        </li>
      ))}
    </ol>
  );
}
