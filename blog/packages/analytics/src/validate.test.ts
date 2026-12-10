import { describe, expect, test } from "vite-plus/test";
import { MAX_EVENTS_PER_REQUEST } from "./event.ts";
import { parseEventBatch, parseEventInput } from "./validate.ts";

const valid = {
  id: "0b5b3c2e-6f0a-4c39-9a3e-2f1f6f0c9a11",
  name: "page_view",
  occurredAt: "2026-12-09T01:02:03.000Z",
  anonymousId: "anon",
  userId: null,
  sessionId: "session",
  path: "/posts/hello/",
  referrer: "https://example.com/",
  properties: { title: "hello", count: 1, done: true, note: null },
};

const tooManyProperties = Object.fromEntries(Array.from({ length: 26 }, (_, i) => [`p${i}`, i]));

describe("parseEventInput", () => {
  test("形の合うイベントをそのまま受け取る", () => {
    expect(parseEventInput(valid)).toEqual(valid);
  });

  test("任意の項目が無ければ null と空のプロパティで埋める", () => {
    expect(
      parseEventInput({ id: "x", name: "signup", occurredAt: "2026-12-09T00:00:00Z" }),
    ).toEqual({
      id: "x",
      name: "signup",
      occurredAt: "2026-12-09T00:00:00.000Z",
      anonymousId: null,
      userId: null,
      sessionId: null,
      path: null,
      referrer: null,
      properties: {},
    });
  });

  test.each([
    ["名前が snake_case でない", { ...valid, name: "PageView" }],
    ["名前が 40 文字を超える", { ...valid, name: `a${"b".repeat(40)}` }],
    ["日時が読めない", { ...valid, occurredAt: "yesterday" }],
    ["パスが / で始まらない", { ...valid, path: "posts/hello/" }],
    ["プロパティの値がオブジェクト", { ...valid, properties: { nested: { a: 1 } } }],
    ["プロパティの値が有限でない数", { ...valid, properties: { ratio: Number.POSITIVE_INFINITY } }],
    ["プロパティのキーが snake_case でない", { ...valid, properties: { "Page Title": "x" } }],
    ["プロパティが 25 個を超える", { ...valid, properties: tooManyProperties }],
    ["ID が空", { ...valid, id: "" }],
  ])("%s ものは受け取らない", (_, input) => {
    expect(parseEventInput(input)).toBeUndefined();
  });
});

describe("parseEventBatch", () => {
  test("events の配列を受け取る", () => {
    expect(parseEventBatch({ events: [valid, valid] })).toHaveLength(2);
  });

  test("一つでも形の合わないイベントがあれば全体を受け取らない", () => {
    expect(parseEventBatch({ events: [valid, { ...valid, name: "" }] })).toBeUndefined();
  });

  test("空の配列と上限を超える配列は受け取らない", () => {
    expect(parseEventBatch({ events: [] })).toBeUndefined();
    expect(
      parseEventBatch({ events: Array.from({ length: MAX_EVENTS_PER_REQUEST + 1 }, () => valid) }),
    ).toBeUndefined();
  });
});
