import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { FormattedMessage } from "react-intl";

/** Shown when /config.json cannot be read, before there is anything to sign in to. */
export function ConfigErrorScreen() {
  return (
    <Screen title={<FormattedMessage id="errors.title" />}>
      <p role="alert">
        <FormattedMessage id="errors.config" />
      </p>
      <Button
        onClick={() => {
          window.location.reload();
        }}
      >
        <FormattedMessage id="errors.retry" />
      </Button>
    </Screen>
  );
}
