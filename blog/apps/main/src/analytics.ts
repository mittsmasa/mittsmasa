import {
  type Analytics,
  createAnalytics,
  trackPageViews as trackPageViewsOf,
} from "@blog/analytics/client";

export type BlogEvents = {
  scroll: { percent_scrolled: 100 };
  click: { outbound: true; link_domain: string; link_url: string };
  exception: { description: string; fatal: false };
};

const disabled: Analytics<BlogEvents> = {
  track: () => undefined,
  pageView: () => undefined,
  setUserId: () => undefined,
  flush: () => undefined,
};

export const analytics: Analytics<BlogEvents> =
  import.meta.env.PROD && typeof window !== "undefined" ? createAnalytics<BlogEvents>() : disabled;

const MAX_DESCRIPTION_LENGTH = 500;

export function trackException(error: unknown): void {
  const description = error instanceof Error ? error.message : String(error);
  analytics.track("exception", {
    description: description.slice(0, MAX_DESCRIPTION_LENGTH),
    fatal: false,
  });
}

export function trackPageViews(): () => void {
  return trackPageViewsOf(analytics);
}
