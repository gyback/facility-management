import { FormattedMessage } from "react-intl";
import { useWakingUp } from "./use-waking-up";

/** Shown in a form while its command runs, which can take as long as a cold start. */
export function Saving() {
  const isWakingUp = useWakingUp();
  return (
    <p role="status" className="text-sm text-muted-foreground">
      <FormattedMessage id={isWakingUp ? "loading.waking-up" : "saving"} />
    </p>
  );
}
