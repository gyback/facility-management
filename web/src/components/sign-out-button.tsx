import { Button } from "@/components/ui/button";
import { FormattedMessage } from "react-intl";
import { useAuth } from "react-oidc-context";

export function SignOutButton() {
  const auth = useAuth();
  return (
    <Button variant="outline" size="sm" onClick={() => void auth.signoutRedirect()}>
      <FormattedMessage id="sign-out.action" />
    </Button>
  );
}
