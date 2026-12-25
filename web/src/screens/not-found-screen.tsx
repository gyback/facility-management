import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { FormattedMessage } from "react-intl";

export function NotFoundScreen() {
  return (
    <Screen title={<FormattedMessage id="not-found.title" />}>
      <p>
        <FormattedMessage id="not-found.description" />
      </p>
      <Button asChild>
        <Link to="/">
          <FormattedMessage id="not-found.action" />
        </Link>
      </Button>
    </Screen>
  );
}
