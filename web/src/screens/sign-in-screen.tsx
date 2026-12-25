import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { FormattedMessage } from "react-intl";

export function SignInScreen({ failed, onSignIn }: { failed: boolean; onSignIn: () => void }) {
  return (
    <Screen title={<FormattedMessage id="sign-in.title" />}>
      <p>
        <FormattedMessage id="sign-in.description" />
      </p>
      {failed && (
        <p role="alert" className="text-destructive">
          <FormattedMessage id="sign-in.failed" />
        </p>
      )}
      <Button onClick={onSignIn}>
        <FormattedMessage id="sign-in.action" />
      </Button>
    </Screen>
  );
}
