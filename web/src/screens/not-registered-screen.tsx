import { Screen } from "@/components/screen";
import { SignOutButton } from "@/components/sign-out-button";
import { FormattedMessage } from "react-intl";

export function NotRegisteredScreen() {
  return (
    <Screen title={<FormattedMessage id="not-registered.title" />}>
      <p>
        <FormattedMessage id="not-registered.description" />
      </p>
      <SignOutButton />
    </Screen>
  );
}
