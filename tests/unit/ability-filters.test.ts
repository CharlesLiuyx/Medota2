import { describe, expect, it } from "vitest";
import {
  canonicalAbilityQuery,
  isCanonicalAbilityQuery,
  parseAbilityFilters,
} from "@/server/services/ability-filters";

describe("ability query contract", () => {
  it("normalizes filters and drops a valid legacy page on redirect", () => {
    const raw = {
      q: "  Ｂlink  ",
      status: "all",
      hero: "npc_dota_hero_antimage",
      relation: "loadout",
      lang: "en",
      page: "27",
    };
    const { errors, filters } = parseAbilityFilters(raw);
    expect(errors).toEqual([]);
    expect(filters).toStrictEqual({
      q: "blink",
      status: "all",
      hero: "npc_dota_hero_antimage",
      relation: "loadout",
      behavior: "",
      damage: "",
      upgrade: "all",
      lang: "en",
    });
    const canonical = canonicalAbilityQuery(filters);
    expect(canonical).toBe(
      "q=blink&status=all&hero=npc_dota_hero_antimage&relation=loadout&lang=en",
    );
    expect(
      canonicalAbilityQuery(parseAbilityFilters({ q: "blink" }).filters),
    ).toBe("q=blink");
    const normalized = Object.fromEntries(new URLSearchParams(canonical));
    expect(isCanonicalAbilityQuery(normalized, filters)).toBe(true);
    expect(
      isCanonicalAbilityQuery({ ...normalized, page: raw.page }, filters),
    ).toBe(false);
  });

  it("requires a single canonical integer within the legacy page range", () => {
    for (const page of ["0", "01", "1.5", "10001", "nope"]) {
      expect
        .soft(parseAbilityFilters({ page }).errors, page)
        .toContain(`无效页码：${page}`);
    }
    expect(parseAbilityFilters({ page: ["1", "2"] }).errors).toContain(
      "page 只允许一个值。",
    );
  });
});
