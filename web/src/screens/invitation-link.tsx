import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFocusOnMount } from "@/components/use-focus-on-mount";
import { FormField } from "@/forms/form-field";
import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

interface InvitationLinkProps {
  /** Carries the token, so it is as secret: never log it. */
  link: string;
  expiresAt: string;
  onDone: () => void;
}

/** The link of a new invitation, which the API gives only this once. */
export function InvitationLink({ link, expiresAt, onDone }: InvitationLinkProps) {
  const intl = useIntl();
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const input = useRef<HTMLInputElement>(null);
  const [outcome, setOutcome] = useState<"copied" | "failed" | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setOutcome("copied");
    } catch {
      // The browser refused. The user can still copy what is selected now.
      input.current?.select();
      setOutcome("failed");
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-lg border p-4">
      <h3 ref={heading} tabIndex={-1} className="font-semibold outline-none">
        <FormattedMessage id="invitation-link.title" />
      </h3>
      <p>
        <FormattedMessage id="invitation-link.description" />
      </p>
      <FormField label={<FormattedMessage id="invitation-link.label" />} error={undefined}>
        {(control) => (
          <Input
            ref={input}
            readOnly
            value={link}
            onFocus={(event) => {
              event.target.select();
            }}
            {...control}
          />
        )}
      </FormField>
      <p className="text-sm text-muted-foreground">
        <FormattedMessage
          id="invitation-link.expires"
          values={{ date: intl.formatDate(expiresAt, { dateStyle: "medium", timeStyle: "short" }) }}
        />
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void copy()}>
          {outcome === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
          <FormattedMessage id="invitation-link.copy" />
        </Button>
        <Button variant="outline" onClick={onDone}>
          <FormattedMessage id="invitation-link.done" />
        </Button>
      </div>
      <p role="status" className="text-sm">
        {outcome && <FormattedMessage id={`invitation-link.${outcome}`} />}
      </p>
    </div>
  );
}
