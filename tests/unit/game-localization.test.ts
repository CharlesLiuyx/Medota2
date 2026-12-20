import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { cachedUnitTokens } from "@/importers/dota-vpk/source-cache";
import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ readFile: vi.fn(), query: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("node:fs/promises", () => ({ readFile: mocks.readFile }));
vi.mock("@/config/env", () => ({ loadLocalEnv: vi.fn() }));
vi.mock("@/server/db/client", () => ({
  getWebDatabase: async () => ({ query: mocks.query }),
}));
import {
  abilityTooltipTokens,
  getGameLocalization,
  warmGameLocalization,
} from "@/server/services/game-localization";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
describe("snapshot-bound game text", () => {
  it("skips a redundant hint but verifies the file again on navigation", async () => {
    const data = Buffer.from('"lang" { "Tokens" { "hero" "Axe" } }');
    const commit = "c".repeat(40);
    mocks.query.mockResolvedValue({
      rows: [
        {
          raw_sha256: createHash("sha256").update(data).digest("hex"),
          source_commit: commit,
        },
      ],
    });
    mocks.readFile.mockResolvedValue(data);
    await warmGameLocalization("warmed", commit, "en-US");
    await warmGameLocalization("warmed", commit, "en-US");
    expect(mocks.query).toHaveBeenCalledTimes(1);
    mocks.readFile.mockResolvedValue(Buffer.from("different data"));
    expect(await getGameLocalization("warmed", commit, "en-US")).toEqual({});
    expect(mocks.query).toHaveBeenCalledTimes(2);
  });
  it("shares only identical raw token files and keeps name supplements out of them", () => {
    const source = '"lang" { "Tokens" { "Hero" "Axe" } }';
    const index = cachedUnitTokens(source);
    expect(Object.isFrozen(index)).toBe(true);
    expect(cachedUnitTokens(source)).toBe(index);
    expect(cachedUnitTokens(source.replace("Axe", "斧王"))).toEqual({
      hero: "斧王",
    });
    expect(() => cachedUnitTokens('"lang" {}')).toThrow(/tokens/);
    expect(index).toEqual({ hero: "Axe" });
  });
  it("ships only the displayed cards' notes, labels and referenced variables", () => {
    const source = {
      dota_tooltip_ability_axe_note4: "four",
      dota_tooltip_ability_axe_note1: "one",
      dota_tooltip_ability_axe_call_note1: "other ability",
      dota_tooltip_ability_axe_damage: "$Damage + $Bonus_2",
      dota_tooltip_ability_axe_radius: "unused",
      dota_ability_variable_damage: "damage",
      dota_ability_variable_bonus_2: "bonus",
      dota_tooltip_ability_spin_radius: "radius",
    };
    const tokens = abilityTooltipTokens(source, [
      { internal_name: "axe", values: [{ value_key: "Damage" }] },
      { internal_name: "spin", values: [{ value_key: "radius" }] },
    ]);
    expect(Object.values(tokens)).toEqual([
      "four",
      "one",
      "$Damage + $Bonus_2",
      "damage",
      "bonus",
      "radius",
    ]);
    expect(
      abilityTooltipTokens(source, [{ internal_name: "axe_call", values: [] }]),
    ).toEqual({ dota_tooltip_ability_axe_call_note1: "other ability" });
  });

  it("scopes researched names to the checked commit even when another commit shares the parsed file cache", async () => {
    const data = Buffer.from('"lang" { "Tokens" { "existing_name" "原名" } }');
    const hash = createHash("sha256").update(data).digest("hex");
    const commit = "f4c45719314754567cb4ef4fe343bbc790a311f4";
    mocks.query.mockResolvedValue({
      rows: [{ raw_sha256: hash, source_commit: commit }],
    });
    mocks.readFile.mockResolvedValue(data);
    expect(
      (await getGameLocalization("reviewed", commit, "zh-CN"))
        .dota_tooltip_ability_dazzle_weave,
    ).toBe("编织");
    mocks.query.mockResolvedValue({
      rows: [{ raw_sha256: hash, source_commit: "b".repeat(40) }],
    });
    expect(
      (await getGameLocalization("unreviewed", null, "zh-CN"))
        .dota_tooltip_ability_dazzle_weave,
    ).toBeUndefined();
    expect(await getGameLocalization("conflict", commit, "zh-CN")).toEqual({});
  });

  it("recovers differently cased names only after verifying the full source hash", async () => {
    const data = Buffer.from(
      '"lang" { "Tokens" { "DOTA_Tooltip_Ability_broodmother_spin_web" "织网" } }',
    );
    const commit = "a".repeat(40);
    mocks.query.mockResolvedValue({
      rows: [
        {
          raw_sha256: createHash("sha256").update(data).digest("hex"),
          source_commit: commit,
        },
      ],
    });
    mocks.readFile.mockResolvedValue(data);
    vi.stubEnv("DOTA_VPK_WORKTREE_ROOT", "/verified-game-sources");
    expect(
      (await getGameLocalization("catalog", commit, "zh-CN"))
        .dota_tooltip_ability_broodmother_spin_web,
    ).toBe("织网");
    expect(mocks.readFile).toHaveBeenCalledWith(
      resolve(
        `/verified-game-sources/${commit}/resource/localization/abilities_schinese.txt`,
      ),
    );
    // A changed checkout must not reuse the previously verified parsed cache.
    mocks.readFile.mockResolvedValue(Buffer.from("different version"));
    expect(await getGameLocalization("catalog", commit, "zh-CN")).toEqual({});
    expect(
      await getGameLocalization("catalog", "b".repeat(40), "zh-CN"),
    ).toEqual({});
  });
});
