import { useApi } from "@/api/api-context";
import { ApiError } from "@/api/api-error";
import { currentUserQuery } from "@/api/queries";
import { ErrorState } from "@/components/error-state";
import { Loading } from "@/components/loading";
import { NotRegisteredScreen } from "@/screens/not-registered-screen";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

/**
 * Shows the screens to someone whose identity is linked to a user, and how to get an invitation to
 * everyone else (ADR-0015).
 */
export function RegistrationGate({ children }: { children: ReactNode }) {
  const { data, error, refetch } = useQuery(currentUserQuery(useApi()));

  if (
    data?.isRegistered === false ||
    (error instanceof ApiError && error.code === "user-not-registered")
  ) {
    return <NotRegisteredScreen />;
  }
  if (data) return children;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  return <Loading />;
}
