import { dataOf } from "@/api/client";
import { stayKey } from "@/api/queries";
import type { CommentSource } from "./comment-source";

/** The comments on a stay. */
export function stayComments(stayId: string): CommentSource {
  const thread = { path: { stayId } };
  const comment = (commentId: string) => ({ path: { stayId, commentId } });
  return {
    ownerKey: stayKey(stayId),
    list: (api, signal) => dataOf(api.GET("/stays/{stayId}/comments", { params: thread, signal })),
    versions: (api, commentId, signal) =>
      dataOf(
        api.GET("/stays/{stayId}/comments/{commentId}/versions", {
          params: comment(commentId),
          signal,
        }),
      ),
    post: (api, body) =>
      dataOf(api.POST("/stays/{stayId}/comments", { params: thread, body: { body } })),
    edit: (api, commentId, body) =>
      dataOf(
        api.PUT("/stays/{stayId}/comments/{commentId}", {
          params: comment(commentId),
          body: { body },
        }),
      ),
    delete: (api, commentId) =>
      dataOf(api.DELETE("/stays/{stayId}/comments/{commentId}", { params: comment(commentId) })),
  };
}
