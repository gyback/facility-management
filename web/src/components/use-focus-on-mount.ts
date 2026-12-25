import { useEffect, useRef } from "react";

/**
 * Moves the focus to an element when it appears in place of the one that had it, which also makes
 * a screen reader read it. The element needs `tabIndex={-1}`.
 */
export function useFocusOnMount<Target extends HTMLElement>() {
  const target = useRef<Target>(null);
  useEffect(() => {
    target.current?.focus();
  }, []);
  return target;
}
