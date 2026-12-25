import { Loading } from "@/components/loading";
import type { MessageId } from "@/i18n/catalogues";
import { SignInScreen } from "@/screens/sign-in-screen";
import type { ReactNode } from "react";
import { useAuth, type ErrorContext } from "react-oidc-context";
import { invitationPath, readInvitationToken } from "./invitation-token";
import { currentPath, type SignInState } from "./return-path";

/** Shows the app to someone who is signed in, and the sign-in screen to everyone else. */
export function AuthGate({ children }: { children: ReactNode }) {
  const auth = useAuth();

  // Not `isAuthenticated`: an expired access token can still be renewed (session.ts).
  if (auth.user) return children;
  if (auth.isLoading) return <Loading />;

  const returnTo = currentPath();
  const signIn = () => {
    const state: SignInState = { returnTo };
    void auth.signinRedirect({ state });
  };
  const isInvited = returnTo.startsWith(invitationPath) && readInvitationToken() !== null;
  return <SignInScreen isInvited={isInvited} problem={problemId(auth.error)} onSignIn={signIn} />;
}

function problemId(error: ErrorContext | undefined): MessageId | undefined {
  if (error === undefined) return undefined;
  // The tokens are forgotten before the redirect, so only signing out at the provider failed.
  return error.source === "signoutRedirect" ? "sign-out.incomplete" : "sign-in.failed";
}
