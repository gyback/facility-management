import { type CommandApi, type components, type QueryClientApi } from "@/api/client";
import { queryOptions, type QueryKey } from "@tanstack/react-query";

export type Comment = components["schemas"]["CommentResponse"];
export type CommentVersion = components["schemas"]["CommentVersionResponse"];

/**
 * Where a thread's comments are. The API has the same comments in every feature, but each feature
 * has endpoints of its own for them (ADR-0013).
 */
export interface CommentSource {
  /** The query key of what the comments are about. Loading that again loads its comments too. */
  ownerKey: QueryKey;
  list: (api: QueryClientApi, signal: AbortSignal) => Promise<Comment[]>;
  versions: (
    api: QueryClientApi,
    commentId: string,
    signal: AbortSignal,
  ) => Promise<CommentVersion[]>;
  post: (api: CommandApi, body: string) => Promise<unknown>;
  edit: (api: CommandApi, commentId: string, body: string) => Promise<unknown>;
  delete: (api: CommandApi, commentId: string) => Promise<unknown>;
}

export function commentsKey({ ownerKey }: CommentSource) {
  return [...ownerKey, "comments"] as const;
}

/**
 * Shorter than for other queries. A conversation is loaded again when the user comes back to it,
 * which is how it picks up what others wrote.
 */
const staleTime = 5_000;

/** The thread as members see it, the oldest comment first. */
export function commentsQuery(api: QueryClientApi, source: CommentSource) {
  // The key identifies the source, and there is one API.
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  return queryOptions({
    queryKey: commentsKey(source),
    queryFn: ({ signal }) => source.list(api, signal),
    staleTime,
  });
}

/** Every version of a comment, the current one first. Loaded again together with the thread. */
export function commentVersionsQuery(
  api: QueryClientApi,
  source: CommentSource,
  commentId: string,
) {
  // The key identifies the source, and there is one API.
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  return queryOptions({
    queryKey: [...commentsKey(source), commentId, "versions"],
    queryFn: ({ signal }) => source.versions(api, commentId, signal),
    staleTime,
  });
}
