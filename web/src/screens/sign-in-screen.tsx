import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import type { MessageId } from "@/i18n/catalogues";
import { FormattedMessage } from "react-intl";

interface SignInScreenProps {
  /** What went wrong before the user got here. */
  problem: MessageId | undefined;
  onSignIn: () => void;
}

export function SignInScreen({ problem, onSignIn }: SignInScreenProps) {
  return (
    <Screen title={<FormattedMessage id="sign-in.title" />}>
      <p>
        <FormattedMessage id="sign-in.description" />
      </p>
      {problem !== undefined && (
        <p role="alert" className="text-destructive">
          <FormattedMessage id={problem} />
        </p>
      )}
      <Button onClick={onSignIn}>
        <FormattedMessage id="sign-in.action" />
      </Button>
    </Screen>
  );
}
