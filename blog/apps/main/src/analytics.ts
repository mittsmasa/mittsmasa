import { type Analytics, createAnalytics } from "@blog/analytics/client";

const disabled: Analytics = {
  track: () => undefined,
  pageView: () => undefined,
  setUserId: () => undefined,
  flush: () => undefined,
};

export const analytics: Analytics =
  import.meta.env.PROD && typeof window !== "undefined" ? createAnalytics() : disabled;

const MAX_DESCRIPTION_LENGTH = 500;

export function trackException(error: unknown): void {
  const description = error instanceof Error ? error.message : String(error);
  analytics.track("exception", {
    description: description.slice(0, MAX_DESCRIPTION_LENGTH),
    fatal: false,
  });
}
