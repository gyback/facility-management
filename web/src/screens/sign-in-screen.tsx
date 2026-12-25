import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import type { MessageId } from "@/i18n/catalogues";
import { FormattedMessage } from "react-intl";

interface SignInScreenProps {
  /** Whether the user opened an invitation link. */
  isInvited: boolean;
  /** What went wrong before the user got here. */
  problem: MessageId | undefined;
  onSignIn: () => void;
}

export function SignInScreen({ isInvited, problem, onSignIn }: SignInScreenProps) {
  return (
    <Screen title={<FormattedMessage id="sign-in.title" />}>
      <p>
        <FormattedMessage id={isInvited ? "sign-in.invited" : "sign-in.description"} />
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
