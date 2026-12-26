import { useQueryClient } from "@tanstack/react-query";
import type { CommentSource } from "./comment-source";

/** Loads the thread again, and what it is about: a failure can mean that either is gone. */
export function useRefreshThread({ ownerKey }: CommentSource) {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: ownerKey });
}
