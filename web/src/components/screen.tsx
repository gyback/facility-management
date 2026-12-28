import type { ReactNode, Ref } from "react";
import { LanguageSelect } from "./language-select";

interface ScreenProps {
  title: ReactNode;
  /** For moving the focus to the title. */
  headingRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}

/** A single message in the middle of the page, for when there is nothing else to show. */
export function Screen({ title, headingRef, children }: ScreenProps) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 p-6">
      <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold outline-none">
        {title}
      </h1>
      {children}
      <LanguageSelect />
    </main>
  );
}
