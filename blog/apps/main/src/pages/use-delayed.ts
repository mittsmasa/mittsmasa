import { useEffect, useState } from "react";

type Timing = {
  delayMs: number;
  minVisibleMs: number;
};

export function useDelayed(value: boolean, { delayMs, minVisibleMs }: Timing): boolean {
  const [elapsed, setElapsed] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!value) return;
    const timer = setTimeout(() => {
      setElapsed(true);
      setHeld(true);
    }, delayMs);
    return () => {
      clearTimeout(timer);
      setElapsed(false);
    };
  }, [value, delayMs]);

  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => {
      setHeld(false);
    }, minVisibleMs);
    return () => {
      clearTimeout(timer);
    };
  }, [held, minVisibleMs]);

  return (value && elapsed) || held;
}
