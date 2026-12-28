import { RegistrationGate } from "@/auth/registration-gate";
import { LanguageSelect } from "@/components/language-select";
import { SignOutButton } from "@/components/sign-out-button";
import { Link, Outlet } from "@tanstack/react-router";
import { FormattedMessage } from "react-intl";

/** The frame around every screen that needs a registered user. */
export function AppLayout() {
  return (
    <RegistrationGate>
      <header className="border-b">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <Link to="/" className="font-semibold">
            <FormattedMessage id="app.name" />
          </Link>
          <div className="flex items-center gap-4">
            <Link to="/profile" className="text-sm underline underline-offset-4">
              <FormattedMessage id="profile.open" />
            </Link>
            <Link to="/help" className="text-sm underline underline-offset-4">
              <FormattedMessage id="help.title" />
            </Link>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl p-4">
        <Outlet />
      </main>
      <footer className="mx-auto max-w-3xl p-4">
        <LanguageSelect />
      </footer>
    </RegistrationGate>
  );
}
