import { isLanguage, languages, type Language } from "@/i18n/catalogues";
import { useLanguage } from "@/i18n/language-context";
import { Languages } from "lucide-react";
import { useId } from "react";
import { FormattedMessage } from "react-intl";

// Each in its own language, for someone who cannot read the one that is shown.
const names: Readonly<Record<Language, string>> = { en: "English", sv: "Svenska" };

export function LanguageSelect() {
  const id = useId();
  const { language, chooseLanguage } = useLanguage();
  return (
    <div className="flex items-center gap-2 text-sm">
      <Languages aria-hidden className="size-4 shrink-0" />
      <label htmlFor={id}>
        <FormattedMessage id="language.title" />
      </label>
      <select
        id={id}
        value={language}
        onChange={({ target: { value } }) => {
          if (isLanguage(value)) chooseLanguage(value);
        }}
        className="h-11 rounded-md border border-input bg-background px-3 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        {languages.map((option) => (
          <option key={option} value={option} lang={option}>
            {names[option]}
          </option>
        ))}
      </select>
    </div>
  );
}
