import { useEffect } from "react";
import { useIntl } from "react-intl";

/**
 * Names the page in the browser's tab and history, and to a screen reader (WCAG 2.4.2). A screen
 * without a title of its own has the app's name, as in index.html.
 */
export function usePageTitle(page: string) {
  const intl = useIntl();
  const app = intl.formatMessage({ id: "app.name" });
  const title = intl.formatMessage({ id: "app.page-title" }, { page, app });

  useEffect(() => {
    document.title = title;
    return () => {
      document.title = app;
    };
  }, [title, app]);
}
