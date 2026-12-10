import { type RefObject, useEffect, useEffectEvent } from "react";

export function useReadToEnd(
  end: RefObject<Element | null>,
  pageKey: string,
  onReached: () => void,
): void {
  const reached = useEffectEvent(onReached);
  useEffect(() => {
    const element = end.current;
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      reached();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [end, pageKey]);
}
