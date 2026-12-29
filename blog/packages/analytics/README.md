# @blog/analytics

ブラウザとサーバーの両方で起きたことを、同じ形の行として、アプリの DB（いまは Cloudflare D1）のテーブル 1 枚に貯める小さな仕組みです。アナリティクス専用の DB は作りません。外部の解析サービスには何も送りません。集計と可視化は SQL や好きなツールに任せます。

## 使う言葉

GA4 や Segment、Umami と同じ語彙だけを使います。

- event: 起きたこと 1 件。`name` と `properties` を持つ
- `page_view`: ページを見たことを表す event の名前
- `anonymous_id`: ブラウザごとの ID。Cookie `analytics_anonymous_id` に 400 日置く。ブラウザは無いときだけ作り、期限はサーバーが `Set-Cookie` で延ばす
- `session_id`: 30 分操作が無ければ切れる ID。Cookie `analytics_session_id` に置き、送るたびに 30 分延ばす
- `user_id`: ログインしているときだけ、アプリが渡す ID
- `source`: `client`（ブラウザから届いた）か `server`（サーバーで記録した）か

ID を Cookie に置くので、サーバー側の記録も同じ `anonymous_id` と `session_id` で結び付きます。

## ブラウザ

```ts
import { createAnalytics, trackPageViews } from "@blog/analytics/client";

const analytics = createAnalytics();
trackPageViews(analytics);
analytics.track("share_click", { target: "x" });
analytics.setUserId("user-1");
```

`trackPageViews` は最初の表示と、Navigation API での画面遷移ごとに `page_view` を送ります。送り先は同じオリジンの `/api/events` で、`navigator.sendBeacon` を使います。URL のクエリは送りません。

イベントはその場では送らず、メモリに貯めます。画面が隠れたとき（`visibilitychange` が hidden か `pagehide`）に、貯めた分を 1 回で送ります。20 件たまったときと、次の 1 件を足すと本文が 32 KiB を超えるときは、隠れるのを待たずに送ります。`analytics.flush()` で今すぐ送ることもできます。

イベント名と properties の対応表を型引数で渡すと、`track` はその名前と形だけを受け付けます。対応表にない名前や、形の合わない properties は型エラーになります。`page_view` は `pageView` で送るので、`track` には渡せません。必須のキーが無い名前だけ、properties を省略できます。

```ts
type Events = {
  share_click: { target: string };
  menu_open: { from?: string };
};

const analytics = createAnalytics<Events>();
analytics.track("share_click", { target: "x" });
analytics.track("menu_open");
```

型引数を省くと、どの名前でも `Properties` を送れます。確かめるのは型だけで、受け口は名前ごとの中身までは見ません。

## サーバー

```ts
import {
  collectEvents,
  createServerTracker,
  d1Store,
  EVENTS_ENDPOINT,
} from "@blog/analytics/server";

const store = d1Store(env.DB);

if (pathname === EVENTS_ENDPOINT) {
  return collectEvents(request, store, { limiter: env.EVENTS_RATE_LIMITER });
}

await createServerTracker(request, store).track("comment_post", { length: 120 }, { userId });
```

`collectEvents` は同じオリジンからの送信だけを受け、受信時刻・User-Agent・国（`request.cf.country`）を足して保存します。IP アドレスは保存しません。名前とプロパティのキーは snake_case、プロパティは 25 個まで、値は文字列・数・真偽値・null です。ボットらしい User-Agent からの送信は捨てます。

`limiter` には、`limit({ key })` が `{ success }` を返すもの（Cloudflare の Rate Limiting バインディング）を渡します。キーは `cf-connecting-ip` です。制限を超えた送信は保存せず 429 を返します。`limiter` を省くと回数を数えません。

保存できたときは、応答の `Set-Cookie` で `analytics_anonymous_id` と `analytics_session_id` を付け直します。Safari は JavaScript で書いた Cookie の期限を 7 日に縮めるので、匿名 ID の期限はサーバーから延ばします。

本文は 32 KiB までです。超えたら、読み終える前に 413 を返します。保存に失敗したら、エラーを `console.error` で出して 503 を返します。

保存先を D1 以外にしたいときは、`insert(events)` を持つ `EventStore` を自分で書きます。

## テーブル

アプリの DB に `analytics_events` を 1 枚足します。ほかのテーブルとぶつからないよう `analytics_` を付けています。`properties` は JSON 文字列です。アプリのマイグレーションに次を足してください（mittsmasa では `apps/main/migrations/0001_create_analytics_events.sql`）。

```sql
CREATE TABLE analytics_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('client', 'server')),
  occurred_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  anonymous_id TEXT,
  user_id TEXT,
  session_id TEXT,
  path TEXT,
  referrer TEXT,
  user_agent TEXT,
  country TEXT,
  properties TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX analytics_events_occurred_at ON analytics_events (occurred_at);

CREATE INDEX analytics_events_session_id ON analytics_events (session_id);

CREATE INDEX analytics_events_name_occurred_at ON analytics_events (name, occurred_at);
```

## GA でよく見る数字の出し方

mittsmasa の記事別の閲覧数、読了、流入元は、`apps/main/scripts/analytics-report.ts` で出せます。使い方は `blog/content/README.md` にあります。ほかの数字は、次の SQL を元に出します。

```sql
SELECT date(occurred_at) AS day,
       count(*) AS page_views,
       count(DISTINCT anonymous_id) AS users,
       count(DISTINCT session_id) AS sessions
FROM analytics_events
WHERE name = 'page_view'
GROUP BY day ORDER BY day;

SELECT path, count(*) AS page_views
FROM analytics_events WHERE name = 'page_view'
GROUP BY path ORDER BY page_views DESC LIMIT 20;

SELECT referrer, count(DISTINCT session_id) AS sessions
FROM analytics_events WHERE name = 'page_view' AND referrer IS NOT NULL
GROUP BY referrer ORDER BY sessions DESC LIMIT 20;

SELECT count(*) AS sessions,
       sum(page_views = 1) AS bounced_sessions
FROM (
  SELECT session_id, count(*) AS page_views
  FROM analytics_events WHERE name = 'page_view'
  GROUP BY session_id
);

SELECT session_id,
       (julianday(max(occurred_at)) - julianday(min(occurred_at))) * 86400 AS seconds
FROM analytics_events
GROUP BY session_id;

SELECT json_extract(properties, '$.target') AS target, count(*) AS clicks
FROM analytics_events WHERE name = 'share_click'
GROUP BY target;
```
