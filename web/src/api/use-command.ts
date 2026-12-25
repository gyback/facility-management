import { hashKey, useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useRef } from "react";
import { useApi } from "./api-context";
import type { CommandApi } from "./client";

interface CommandOptions<Input, Result> {
  /** Sends the command, e.g. `(api, input) => dataOf(api.POST("/facilities", { body: input }))`. */
  send: (api: CommandApi, input: Input) => Promise<Result>;
  /** The queries whose data the command changes. */
  invalidates?: QueryKey[];
}

/** Called for the last run only, and not once the component is gone. */
interface RunOptions<Result> {
  onSuccess?: (result: Result) => void;
  onError?: (error: Error) => void;
}

/**
 * Runs a command with one idempotency key per user action (ADR-0017). Running the same input again
 * after a failure, or before the first attempt has finished, is a retry and sends the same key.
 * Another input, or the same input after a success, is a new action with a new key.
 */
export function useCommand<Input, Result>({
  send,
  invalidates = [],
}: CommandOptions<Input, Result>) {
  const api = useApi();
  const queryClient = useQueryClient();
  const action = useRef<{ inputHash: string; key: string } | null>(null);

  const { mutate, data, error, isPending, isSuccess, reset } = useMutation({
    mutationFn: ({ input, key }: { input: Input; key: string }) => send(api.command(key), input),
    onSuccess: (_result, { key }) => {
      if (action.current?.key === key) action.current = null;
      for (const queryKey of invalidates) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });

  const run = (input: Input, options?: RunOptions<Result>) => {
    const inputHash = hashKey([input]);
    if (action.current?.inputHash !== inputHash) {
      action.current = { inputHash, key: crypto.randomUUID() };
    }
    mutate(
      { input, key: action.current.key },
      {
        onSuccess: (result) => options?.onSuccess?.(result),
        onError: (error) => options?.onError?.(error),
      },
    );
  };

  return { run, data, error, isPending, isSuccess, reset };
}
