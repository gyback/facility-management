import { useEffect, useState } from "react";

const WAKING_UP_AFTER_MS = 4_000;

/**
 * Whether something has been pending for so long that the service is probably waking up
 * (ADR-0006). It goes by time rather than by failed attempts, because a cold start can also hold
 * the first attempt open. Counts from when the component mounts.
 */
export function useWakingUp(): boolean {
  const [isWakingUp, setIsWakingUp] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsWakingUp(true);
    }, WAKING_UP_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);

  return isWakingUp;
}
