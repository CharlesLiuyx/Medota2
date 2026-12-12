import { describe, expect, it } from "vitest";
import {
  assertListCursorMatches,
  createListFilterIdentity,
  decodeListCursor,
  encodeListCursor,
  type AbilityListCursor,
  type HeroListCursor,
  type ListCursorExpectation,
} from "@/server/services/catalog-cursor";

const identity = {
  catalogDatasetVersionId: "11111111-1111-4111-8111-111111111111",
  assetDatasetVersionId: "22222222-2222-4222-8222-222222222222",
  filterIdentity: createListFilterIdentity("lang=zh-CN&q=%E9%9B%B7"),
};
const ability: AbilityListCursor = {
  ...identity,
  version: 1,
  entityKind: "abilities",
  locale: "zh-CN",
  sort: ["雷神之怒 ⚡", "zuus_thundergods_wrath"],
};
const hero: HeroListCursor = {
  ...identity,
  version: 1,
  entityKind: "heroes",
  locale: "en",
  sort: [3, 145],
};

describe("list cursor codec", () => {
  it("preserves numeric and localized sort tuples", () => {
    expect(decodeListCursor(encodeListCursor(hero))).toEqual(hero);
    expect(decodeListCursor(encodeListCursor(ability))).toEqual(ability);
  });

  it("binds continuation to every stream key", () => {
    const stream: ListCursorExpectation = {
      ...identity,
      entityKind: "abilities",
      locale: "zh-CN",
    };
    assertListCursorMatches(ability, stream);

    const changes = {
      entityKind: "heroes",
      locale: "en",
      filterIdentity: "0".repeat(64),
      catalogDatasetVersionId: "33333333-3333-4333-8333-333333333333",
      assetDatasetVersionId: "44444444-4444-4444-8444-444444444444",
    } satisfies Required<ListCursorExpectation>;
    for (const [key, value] of Object.entries(changes)) {
      expect
        .soft(
          () => assertListCursorMatches(ability, { ...stream, [key]: value }),
          key,
        )
        .toThrowError(expect.objectContaining({ code: "stream_mismatch" }));
    }
  });

  it("rejects corrupt encoding and non-strict payloads as invalid cursors", () => {
    const raw = (value: string) => Buffer.from(value).toString("base64url");
    const invalid = {
      empty: "",
      alphabet: "not+base64url",
      oversized: "a".repeat(4097),
      json: raw("{"),
      rank: raw(JSON.stringify({ ...hero, sort: [4, 1] })),
      extra: raw(JSON.stringify({ ...ability, extra: true })),
    };
    for (const [reason, encoded] of Object.entries(invalid)) {
      expect
        .soft(() => decodeListCursor(encoded), reason)
        .toThrowError(expect.objectContaining({ code: "invalid_cursor" }));
    }
  });
});
