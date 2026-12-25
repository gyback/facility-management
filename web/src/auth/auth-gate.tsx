import { Loading } from "@/components/loading";
import { SignInScreen } from "@/screens/sign-in-screen";
import type { ReactNode } from "react";
import { useAuth } from "react-oidc-context";
import { currentPath, type SignInState } from "./return-path";

/** Shows the app to someone who is signed in, and the sign-in screen to everyone else. */
export function AuthGate({ children }: { children: ReactNode }) {
  const auth = useAuth();

  // Not `isAuthenticated`: an expired access token can still be renewed (session.ts).
  if (auth.user) return children;
  if (auth.isLoading) return <Loading />;

  const signIn = () => {
    const state: SignInState = { returnTo: currentPath() };
    void auth.signinRedirect({ state });
  };
  return <SignInScreen failed={auth.error !== undefined} onSignIn={signIn} />;
}
