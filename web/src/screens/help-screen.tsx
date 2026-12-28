import { LanguageSelect } from "@/components/language-select";
import { usePageTitle } from "@/components/use-page-title";
import { Link } from "@tanstack/react-router";
import { FormattedMessage, useIntl } from "react-intl";

/** Help for the family. Asks the API for nothing, so it opens at once during a cold start too. */
export function HelpScreen() {
  usePageTitle(useIntl().formatMessage({ id: "help.title" }));

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-4">
      <div className="flex flex-col gap-1">
        <Link to="/" className="self-start text-sm underline underline-offset-4">
          <FormattedMessage id="help.back" />
        </Link>
        <h1 className="text-2xl font-semibold">
          <FormattedMessage id="help.title" />
        </h1>
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">
          <FormattedMessage id="help.waking-up.title" />
        </h2>
        <p>
          <FormattedMessage id="help.waking-up.reason" />
        </p>
        <p>
          <FormattedMessage id="help.waking-up.message" />
        </p>
        {/* The loading state's own message, so that the two never differ (ADR-0021). */}
        <blockquote className="border-l-4 pl-4">
          <FormattedMessage id="loading.waking-up" />
        </blockquote>
        <p>
          <FormattedMessage id="help.waking-up.advice" />
        </p>
        <p>
          <FormattedMessage id="help.waking-up.failed" />
        </p>
      </section>
      <LanguageSelect />
    </main>
  );
}
