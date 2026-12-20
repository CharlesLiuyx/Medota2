import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test } from "../e2e/test-fixture";
import { queryReplica, type CatalogReplica } from "@/domain/catalog-replica";
import { getPurposeIndex, PURPOSE_RELEASES } from "@/data/ability-purposes";
import { IMPACT_AXIS, IMPACT_LABELS } from "@/domain/ability-purpose/impact";
import { adjustedOutput } from "@/domain/ability-purpose/output";
import { resolveEffects } from "@/domain/ability-purpose/model";
import { PURPOSE_TAGS, ROLE_KEYS } from "@/domain/ability-purpose/taxonomy";
import {
  calcKey,
  type AbilityCalculation,
} from "@/domain/ability-purpose/ratings";
import type { ReleaseIndex } from "@/domain/releases";
import type { AbilityCardRow } from "@/server/repositories/abilities";
import { parseAbilityFilters } from "@/server/services/ability-filters";
import { INFINITE_LIST_SLICE_LIMIT } from "@/domain/infinite-list";

const catalogId = "5172cbc9-b0c7-4335-99be-5e32e4918abe";
async function reviewedRelease(request: APIRequestContext) {
  const response = await request.get("/api/releases");
  expect(response.ok()).toBe(true);
  const index = (await response.json()) as ReleaseIndex;
  const release = index.releases.find((r) => r.catalogId === catalogId);
  test.skip(!release, "Requires the reviewed 7.42a catalog.");
  return "release=" + encodeURIComponent(release!.id);
}
async function choose(page: Page, name: string, value: string) {
  await page.getByRole("combobox", { name, exact: true }).click();
  await page.getByRole("option", { name: value, exact: true }).click();
}

test("abilities: repeated tags and full-cohort ranks agree across server cursors and the browser replica", async ({
  request,
}) => {
  const release = await reviewedRelease(request);
  const page = async (query: string) => {
    const response = await request.get(
      "/api/catalog/abilities?" + release + "&" + query,
    );
    expect(response.ok(), query).toBeTruthy();
    return (await response.json()) as {
      assetDatasetVersionId: string;
      items: AbilityCardRow[];
      total: number;
      groupCounts?: Record<string, number>;
      previousCursor: string | null;
      nextCursor: string | null;
    };
  };
  const head = await page("status=active");
  expect(head.total).toBe(752);
  const response = await request.post("/api/catalog/replica", {
    data: {
      entity: "abilities",
      locale: "zh-CN",
      datasetVersionId: catalogId,
      assetDatasetVersionId: head.assetDatasetVersionId,
    },
  });
  expect(response.ok()).toBeTruthy();
  const replica = (await response.json()) as CatalogReplica;
  const queries = [
    ["purpose=damage&purpose=disable&match=all", null],
    ["tag=tag.0014&path=units", 1],
    ["tag=tag.0013&tag=tag.0114&match=all&metric=stun&level=4", 16],
    ["tag=tag.0013&tag=tag.0114&match=cast", 23],
    ["metric=structure&level=4", 2],
    ["tag=tag.0014&path=units&metric=stun", 0],
    ["metric=damage", 41],
    ["metric=stunMana", 24],
    ["status=unverified", 24],
    ["status=retired", 12],
    ["scope=upgraded&path=siege", 25],
    ["facet=old_choice", 0],
  ] as const;
  for (const [q, total] of queries) {
    const params = new URLSearchParams(q);
    const parsed = parseAbilityFilters(
      Object.fromEntries(
        [...new Set(params.keys())].map((k) => [
          k,
          params.getAll(k).length > 1 ? params.getAll(k) : params.get(k)!,
        ]),
      ),
    );
    expect(parsed.errors).toEqual([]);
    const local = queryReplica(replica, parsed.filters);
    const live = await page(q);
    if (total !== null) expect(live.total, q).toBe(total);
    expect(local.total, q).toBe(live.total);
    expect(local.groupCounts, q).toEqual(live.groupCounts);
    expect(live.items, q).toEqual(
      local.items.slice(0, INFINITE_LIST_SLICE_LIMIT),
    );
    if (live.nextCursor) {
      const next = await page(
        q + "&after=" + encodeURIComponent(live.nextCursor),
      );
      expect(next.items).toEqual(
        local.items.slice(
          INFINITE_LIST_SLICE_LIMIT,
          INFINITE_LIST_SLICE_LIMIT * 2,
        ),
      );
      const previous = await page(
        q + "&before=" + encodeURIComponent(next.previousCursor!),
      );
      expect(previous.items).toEqual(live.items);
      const mismatch = await request.get(
        "/api/catalog/abilities?" +
          release +
          "&purpose=damage&after=" +
          encodeURIComponent(live.nextCursor),
      );
      expect([400, 409]).toContain(mismatch.status());
    }
  }
  const bad = await request.get(
    "/api/catalog/abilities?" + release + "&scope=shard&metric=stun",
  );
  expect(bad.status()).toBe(400);
});

test("abilities: combine tags, change the ranking and preserve context in the table", async ({
  request,
  page,
}) => {
  const release = await reviewedRelease(request);
  await page.goto("/abilities?lang=zh-CN&" + release);
  await expect(
    page.getByRole("button", { name: "表格视图", exact: true }),
  ).toBeEnabled();
  const effects = page.getByRole("button", { name: "效果标签", exact: true });
  await effects.click();
  const search = page.getByRole("searchbox", { name: "搜索效果标签" });
  for (const name of ["眩晕", "范围作用"]) {
    await search.fill(name);
    await page.getByRole("checkbox", { name, exact: true }).check();
  }
  await effects.click();
  await choose(page, "匹配方式", "同一配置全部满足");
  await choose(page, "强度排序", "单次眩晕");
  await expect(page.locator("[data-strength-context]")).toContainText(
    "入榜 16 / 候选 41",
  );
  const exclusions = page.locator("[data-strength-exclusions]");
  await exclusions.locator("summary").click();
  await expect(exclusions).toContainText("缺少可比的单次效果或数值依据 · 25");
  expect(new URL(page.url()).searchParams.getAll("tag")).toEqual([
    "tag.0013",
    "tag.0114",
  ]);
  await page.getByRole("button", { name: "表格视图", exact: true }).click();
  const table = page.locator("[data-entity-catalog-table] table");
  await expect(table.getByText("作用", { exact: true }).first()).toBeVisible();
  await expect(table.getByText("强度", { exact: true }).first()).toBeVisible();
  await expect(table.locator("[data-strength-rank]").first()).toContainText(
    "2.4 秒",
  );
  await expect(page.locator("[data-entity-catalog-table]")).toHaveAttribute(
    "data-catalog-table-ready",
    "true",
  );
  await expect(
    table.locator("thead th[data-catalog-column]").nth(2),
  ).toHaveAttribute("data-catalog-column", "effect:stun");
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: "output/playwright/ability-purpose-ranking.png",
    clip: { x: 0, y: 40, width: 1280, height: 576 },
  });
  await choose(page, "强度排序", "眩晕时长 / 冷却");
  await expect(table.locator("[data-strength-rank]").first()).toContainText(
    "34.3%",
  );
  await expect(page).toHaveURL(/metric=stunCooldown/);
  await page.reload();
  await expect(table.locator("[data-strength-rank]").first()).toContainText(
    "34.3%",
  );
  const strength = table.locator('thead th[data-catalog-column="strength"]');
  await strength.hover();
  await strength
    .getByRole("button", { name: "配置强度列", exact: true })
    .click();
  await page.getByRole("button", { name: "隐藏此列", exact: true }).click();
  await expect(strength).toHaveCount(0);
  await page.reload();
  await expect(page.locator("[data-entity-catalog-table]")).toHaveAttribute(
    "data-catalog-table-ready",
    "true",
  );
  await expect(strength).toHaveCount(0);
  await page.getByRole("button", { name: "重置表格", exact: true }).click();
  await expect(strength).toBeVisible();
  await page.getByRole("button", { name: "清除全部", exact: true }).click();
  await expect(page.locator("[data-strength-context]")).toHaveCount(0);
  expect(new URL(page.url()).searchParams.has("tag")).toBe(false);
  await page.goto("/abilities?lang=zh-CN&facet=old_option&" + release);
  await expect(
    page.getByText("本版没有对应的命石选项。", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "移除命石条件" }).click();
  await expect(page).not.toHaveURL(/facet=/);
  await expect(page.locator("[data-infinite-list-item]").first()).toBeVisible();
});

test("abilities: light static gradients retain the dark body, show different primary roles and disclose targets", async ({
  request,
  page,
}) => {
  const release = await reviewedRelease(request);
  await page.setViewportSize({ width: 1512, height: 1200 });
  await page.goto("/heroes/earthshaker?lang=zh-CN&" + release + "#abilities");
  const first = page.locator("#skill-earthshaker_fissure");
  const middle = page.locator("#skill-earthshaker_enchant_totem");
  const third = page.locator("#skill-earthshaker_aftershock");
  await expect(first).toHaveAttribute("data-purpose", "disable");
  await expect(middle).toHaveAttribute("data-purpose", "empower");
  const paint = (card: typeof first) =>
    card.evaluate((e) => getComputedStyle(e).backgroundImage);
  expect(await paint(first)).toBe(await paint(third));
  expect(await paint(first)).not.toBe(await paint(middle));
  for (const card of [first, middle]) {
    expect(await paint(card)).toContain("linear-gradient(");
    expect(await paint(card)).toContain("rgb(28, 35, 42)");
    expect(await paint(card)).toContain("rgb(19, 26, 32)");
    await expect(card).toHaveCSS("animation-name", "none");
  }
  await expect(first.locator("img").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const left = await first.boundingBox();
  const right = await third.boundingBox();
  if (left && right && left.y >= 0 && Math.abs(left.y - right.y) < 2) {
    await page.screenshot({
      path: "output/playwright/ability-purpose-roles.png",
      clip: {
        x: left.x,
        y: left.y,
        width: right.x + right.width - left.x,
        height: Math.min(700, right.height),
      },
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/abilities/bex_cosmic_horrors?lang=zh-CN&" + release);
  const card = page.locator("#skill-bex_cosmic_horrors");
  await expect(card).toHaveAttribute("data-purpose", "forces");
  await card.locator("[data-purpose-details] summary").click();
  await expect(card.locator("[data-cast-events]")).toContainText("建筑");
  await expect(card.locator("[data-purpose-details]")).toContainText("25%");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.goto("/abilities?metric=stun&lang=en&" + release);
  await expect(page.locator("[data-strength-context]")).toContainText(
    "24 ranked / 677 candidates",
  );
  await expect(page.locator("[data-infinite-list-item]").first()).toContainText(
    "Homing Missile",
  );
  await page.locator("[data-strength-exclusions] summary").click();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("abilities: compare effective scores, total damage and DPS at the selected level", async ({
  page,
  request,
}) => {
  const release = await reviewedRelease(request);
  const url = "/abilities?lang=zh-CN&view=table&purpose=damage&" + release;
  await page.setViewportSize({ width: 1500, height: 880 });
  await page.goto(url);
  const table = page.locator("[data-entity-catalog-table]");
  const ready = () =>
    expect(table).toHaveAttribute("data-catalog-table-ready", "true");
  const cell = (owner: string, key: string) =>
    table.locator(
      `[data-catalog-entity="${owner}"] [data-table-column="calc:${key}"]`,
    );
  const heading = (key: string) =>
    table.locator(`thead th[data-catalog-column="calc:${key}"]`);
  await ready();
  const total = cell("bex_shriek", "totalDamage");
  const rate = cell("bex_shriek", "dps");
  const score = cell("bex_shriek", "damage");
  await expect(total).toHaveText("800");
  await expect(rate).toHaveText("200");
  await expect(cell("bex_shriek", "effectiveDps")).toHaveText("150");
  await expect(cell("bex_eldritch_grasp", "totalDamage")).toHaveText("225");
  await expect(cell("bex_eldritch_grasp", "dps")).toHaveText("75");
  await expect(cell("bex_eldritch_grasp", "effectiveDps")).toHaveText("56.25");
  const initial = await score.innerText();
  await expect(
    table.locator("[data-ability-calculations] summary"),
  ).toContainText("可评分");
  await score.getByRole("button").focus();
  const tip = page.locator('[data-calculation-detail="damage"]');
  await expect(tip).toContainText("百分位");
  const breakdown = tip.locator("[data-output-breakdown]");
  await expect(breakdown.locator("[data-output-factor]")).toHaveCount(4);
  for (const text of [
    "技能冷却 · 12秒",
    "施放耗蓝 · 130",
    "路径宽度参数 · 190",
    "需要持续命中",
    "引导 4秒",
    "折算输出",
    "样本 409",
  ])
    await expect(breakdown).toContainText(text);
  await expect(tip).toContainText("200 × 4 = 800");
  await expect(tip).toContainText("800 ÷ 4 = 200");
  await expect(tip).toContainText("600 ÷ 4 = 150");
  await expect(tip).toContainText("目标护甲 15，有效魔抗 25%");
  await page.screenshot({
    path: "output/playwright/ability-rating-explanation.png",
  });
  await page.keyboard.press("Escape");
  await choose(page, "技能等级", "1 级");
  await expect(total).toHaveText("200");
  await expect(rate).toHaveText("50");
  await expect(cell("bex_shriek", "effectiveDps")).toHaveText("37.5");
  await expect(cell("bex_eldritch_grasp", "totalDamage")).toHaveText("90");
  const damageFilter = page.locator(".purpose-option").filter({
    has: page.locator('input[value="damage"]'),
  });
  const selectedColor = await damageFilter.evaluate(
    (option) => getComputedStyle(option).backgroundColor,
  );
  await damageFilter.click();
  await expect(damageFilter.locator("input")).not.toBeChecked();
  await expect(damageFilter).toHaveCSS("outline-style", "none");
  await expect(damageFilter).toHaveCSS("box-shadow", "none");
  await expect(damageFilter).not.toHaveCSS("background-color", selectedColor);
  await expect(heading("primary")).toBeVisible();
  await expect(page).not.toHaveURL(/[?&](purpose|level)=/);
  await damageFilter.click();
  await ready();
  await expect(total).toHaveText("800");
  await choose(page, "技能等级", "2 级");
  await expect(total).toHaveText("400");
  await choose(page, "技能等级", "满级");
  await expect(total).toHaveText("800");
  await expect(score).toHaveText(initial);
  for (const key of ["totalDamage", "dps", "effectiveDps", "damage"]) {
    const header = heading(key);
    const button = header.getByRole("button", { name: /排序/ }).first();
    await button.click();
    await expect(header).toHaveAttribute("aria-sort", "descending");
    const first = table.locator("tr[data-catalog-entity]").first();
    const value = first.locator(`[data-table-column="calc:${key}"]`);
    await expect(value).not.toHaveText("—");
    expect(Number(await value.innerText())).toBeGreaterThan(
      key === "totalDamage" ? 1000 : 90,
    );
    if (key === "damage") {
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: "output/playwright/ability-rating-sorted.png",
      });
    }
    const high = Number(await value.innerText());
    await button.click();
    await expect(header).toHaveAttribute("aria-sort", "ascending");
    await expect(value).not.toHaveText("—");
    expect(Number(await value.innerText())).toBeLessThan(high);
  }
  await page.goto(url + "&q=舒格斯尖啸");
  await ready();
  await expect(score).toHaveText(initial);
  await expect(total).toHaveText("800");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const key of ["damage", "dps", "effectiveDps", "totalDamage"]) {
    await expect(heading(key)).toBeInViewport({ ratio: 0.99 });
  }
  await score.getByRole("button").click();
  await expect(breakdown).toBeInViewport({ ratio: 0.99 });
  await expect(breakdown.locator("[data-output-factor]")).toHaveCount(4);
  await page.keyboard.press("Escape");
  await rate.getByRole("button").click();
  await expect(tip).toContainText("800 ÷ 4 = 200");
  await expect(breakdown).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("abilities: one-hit DPS, mixed mitigation and saved DPS sort in the catalog", async ({
  page,
  request,
}) => {
  const release = await reviewedRelease(request);
  const url = "/abilities?lang=zh-CN&view=table&purpose=damage&" + release;
  const table = page.locator("[data-entity-catalog-table]");
  const value = (key: string) =>
    table.locator('[data-table-column="calc:' + key + '"]').first();
  await page.setViewportSize({ width: 1440, height: 840 });
  await page.goto(url + "&sort=calc%3AcycleDps&order=desc&q=裂地尖刺");
  await expect(
    table.locator('th[data-catalog-column="calc:dps"]'),
  ).toHaveAttribute("aria-sort", "descending");
  await expect(value("dps")).toHaveText("300");
  await expect(value("effectiveDps")).toHaveText("225");
  await value("dps").getByRole("button").focus();
  const tip = page.locator('[data-calculation-detail="damage"]');
  await expect(tip).toContainText("300 ÷ 1 = 300");
  await expect(tip.locator('[data-damage-part="magical"]')).toContainText(
    "300 → 225",
  );
  await page.keyboard.press("Escape");
  await page.goto(url + "&q=蚀脑");
  await expect(value("dps")).toHaveText("300");
  await expect(value("effectiveDps")).toHaveText("300");
  await page.goto(url + "&q=裂地沟壑");
  await expect(value("dps")).toHaveText("1000");
  await expect(value("effectiveDps")).toHaveText("638.16");
  await expect(
    value("effectiveDps").locator("[data-dps-types] [data-damage-type]"),
  ).toHaveCount(2);
  await expect(table.locator("thead")).toContainText("标注伤害类型");
  await value("damage").getByRole("button").focus();
  await expect(tip.locator('[data-damage-part="physical"]')).toContainText(
    "500 → 263.16",
  );
  await expect(tip.locator('[data-damage-part="magical"]')).toContainText(
    "500 → 375",
  );
  await expect(tip).toContainText("638.16 ÷ 1 = 638.16");
  await page.screenshot({ path: "output/playwright/ability-dps-mixed.png" });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  await expect(table).toHaveAttribute("data-catalog-table-ready", "true");
  await expect(
    table.locator('th[data-catalog-column="calc:totalDamage"]'),
  ).toBeInViewport({ ratio: 0.99 });
  await expect(
    table.locator('th[data-catalog-column="calc:effectiveDps"] button').first(),
  ).toHaveAccessibleName(/减免后 DPS/);
  await page.screenshot({ path: "output/playwright/ability-dps-phone.png" });
  await page.goto(url + "&scope=upgraded&q=隔空取物");
  const telekinesis = table.locator(
    '[data-catalog-entity="rubick_telekinesis"] [data-table-column="calc:damage"]',
  );
  await expect(telekinesis).toHaveText("—");
  await telekinesis.getByRole("button").click();
  await expect(page.locator('[data-calculation-missing="base"]')).toContainText(
    "天赋或升级",
  );
});

test("abilities: benchmark assumptions, fixed values, rank and level survive a reload without sharing estimates", async ({
  page,
  request,
}) => {
  const release = await reviewedRelease(request);
  const url =
    "/abilities?view=table&purpose=damage&sort=calc%3Adamage&order=desc&" +
    release;
  await page.setViewportSize({ width: 1460, height: 850 });
  await page.goto(url + "&lang=zh-CN&q=死神镰刀");
  const table = page.locator("[data-entity-catalog-table]");
  const row = table.locator('[data-catalog-entity="necrolyte_reapers_scythe"]');
  const number = (col: string) =>
    row.locator('[data-table-column="calc:' + col + '"]');
  const total = number("totalDamage");
  const rate = number("dps");
  const score = number("damage");
  const basis = (value: string) =>
    table.locator('[data-rating-basis="' + value + '"]');
  await expect(basis("standard")).toHaveAttribute("aria-pressed", "true");
  await expect(total).toHaveText("900");
  await expect(rate).toHaveText("900");
  await expect(number("effectiveDps")).toHaveText("675");
  await expect(score.locator("[data-scenario-estimate]")).toBeVisible();
  await score.getByRole("button").focus();
  const info = page.locator('[data-calculation-detail="damage"]');
  await expect(info.locator("[data-scenario-note]")).toContainText(
    "已损失 1,000",
  );
  await expect(info).toContainText("1000 × 0.9");
  await expect(info).toContainText("900 ÷ 1 = 900");
  await expect(info).toContainText("675 ÷ 1 = 675");
  await page.screenshot({
    path: "output/playwright/ability-scenario-detail.png",
  });
  await page.keyboard.press("Escape");
  await basis("fixed").click();
  await expect(page).toHaveURL(/[?&]basis=fixed/);
  await expect(total).toHaveText("—");
  await expect(score).toHaveText("—");
  await expect(score.locator("[data-scenario-estimate]")).toHaveCount(0);
  await page.reload();
  await expect(basis("fixed")).toHaveAttribute("aria-pressed", "true");
  await expect(rate).toHaveText("—");
  await choose(page, "技能等级", "1 级");
  await expect(page).toHaveURL(/[?&]basis=fixed/);
  await basis("standard").click();
  await expect(page).not.toHaveURL(/[?&]basis=/);
  await expect(total).toHaveText("700");
  await expect(rate).toHaveText("700");
  await expect(number("effectiveDps")).toHaveText("525");
  await expect(
    table.locator('th[data-catalog-column="calc:damage"]'),
  ).toHaveAttribute("aria-sort", "descending");
  await page.reload();
  await expect(total).toHaveText("700");
  await page.setViewportSize({ width: 390, height: 844 });
  await total.getByRole("button").click();
  await expect(info.locator("[data-scenario-note]")).toBeInViewport();
  await page.screenshot({
    path: "output/playwright/ability-scenario-mobile.png",
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.goto(url + "&lang=en&q=reaper");
  await expect(total).toHaveText("900");
  await total.getByRole("button").click();
  await expect(info.locator("[data-scenario-note]")).toContainText("1,000");
  await expect(info).not.toContainText(/[\u4e00-\u9fff]/u);
});

test("abilities: every role sorts by a numeric percentile and keeps the score visible after a reload", async ({
  page,
  request,
}) => {
  const release = await reviewedRelease(request);
  await page.setViewportSize({ width: 1450, height: 850 });
  const table = page.locator("[data-entity-catalog-table]");
  for (const role of [
    "damage",
    "disable",
    "protect",
    "mobility",
    "intel",
    "forces",
    "empower",
    "growth",
  ]) {
    await page.goto(
      "/abilities?lang=zh-CN&view=table&purpose=" + role + "&" + release,
    );
    await expect(table).toHaveAttribute("data-catalog-table-ready", "true");
    const header = table.locator(`th[data-catalog-column="calc:${role}"]`);
    await header.getByRole("button", { name: /降序排序/ }).click();
    await expect(header).toHaveAttribute("aria-sort", "descending");
    const scores = table.locator(`tbody [data-ability-score="${role}"]`);
    await expect(scores.first()).toBeVisible();
    const values = (await scores.allTextContents()).map(Number);
    expect(values.length).toBeGreaterThan(2);
    expect(
      values.every(
        (x, i) =>
          Number.isFinite(x) &&
          x >= 0 &&
          x <= 100 &&
          (!i || x <= values[i - 1]),
      ),
    ).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(1);
    if (role !== "damage") {
      const first = table
        .locator(`tbody [data-table-column="calc:${role}"] button`)
        .first();
      await first.focus();
      const panel = page.locator(`[data-impact-breakdown="${role}"]`);
      await expect(panel).toBeVisible();
      await expect(panel).toContainText("百分位");
      await expect(panel.locator("[data-impact-term]").first()).toBeVisible();
      await expect(
        panel.locator('[data-impact-factor="cooldown"]'),
      ).toHaveCount(role === "growth" ? 0 : 1);
      await expect(panel.locator('[data-impact-factor="mana"]')).toHaveCount(
        role === "growth" ? 0 : 1,
      );
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
    }
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: `output/playwright/ability-role-${role}.png`,
    });
  }
  const saved = page.url();
  await page.reload();
  await expect(
    table.locator('th[data-catalog-column="calc:growth"]'),
  ).toHaveAttribute("aria-sort", "descending");
  expect(page.url()).toBe(saved);
});

test("abilities: a multi-stage control breakdown and its percentile fit on a narrow English screen", async ({
  page,
  request,
}) => {
  const release = await reviewedRelease(request);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(
    "/abilities?lang=en&view=table&purpose=disable&scope=upgraded&sort=calc%3Adisable&order=desc&q=Stone%20Gaze&" +
      release,
  );
  const table = page.locator("[data-entity-catalog-table]");
  await expect(table).toHaveAttribute("data-catalog-table-ready", "true");
  await table
    .locator(
      '[data-catalog-entity="medusa_stone_gaze"] [data-table-column="calc:disable"] button',
    )
    .click();
  const panel = page.locator('[data-impact-breakdown="disable"]');
  await expect(panel).toBeInViewport({ ratio: 0.99 });
  await expect(panel).toContainText("Percentile");
  await expect(panel).not.toContainText(/[\u4e00-\u9fff]|\{[abc]\}/u);
  await expect(panel.locator('[data-impact-factor="dStoneAmp"]')).toContainText(
    "55%",
  );
  await expect(panel.locator("[data-impact-term]")).toHaveCount(3);
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

test("abilities: benchmark covers every reviewed role at maximum level and isolates unlocks and optional upgrades", async ({
  request,
}) => {
  const releases = (await (
    await request.get("/api/releases")
  ).json()) as ReleaseIndex;
  const published = PURPOSE_RELEASES.filter(
    (p) =>
      p.benchmark &&
      releases.releases.some((r) => r.catalogId === p.datasetVersionId),
  );
  test.skip(!published.length, "Requires a reviewed benchmark release.");
  const columns = [
    ...ROLE_KEYS,
    "primary",
    "totalDamage",
    "dps",
    "effectiveDps",
  ].map((k) => "calc:" + k);
  for (const profile of published) {
    const index = getPurposeIndex(profile)!;
    const url =
      "/api/catalog/table-attributes?kind=ability&release=" +
      encodeURIComponent("c:" + profile.datasetVersionId);
    const { resourceId, benchmark } = await (await request.get(url)).json();
    expect(benchmark).toEqual(profile.benchmark);
    const load = (calculationBasis: string, selected = columns) =>
      request.post(url, {
        data: { resourceId, columns: selected, calculationBasis },
      });
    const response = await load("standard");
    expect(response.ok()).toBeTruthy();
    const result = await response.json();
    expect(result.calculationBasis).toBe("standard");
    const scores: Record<
      string,
      Record<string, AbilityCalculation>
    > = result.values;
    const mismatches: string[] = [];
    const active = [...index].filter(([, v]) => v.status === "active");
    expect(Object.keys(scores).length).toBe(active.length);
    let damageCount = 0;
    for (const [id, p] of active) {
      if (p.status !== "active") continue;
      const unlock = p.requires?.[0];
      const effect = resolveEffects(p, new Set(p.requires));
      const expected = new Set(effect?.tags.map((t) => PURPOSE_TAGS[t].role));
      const entry = scores[id];
      if (
        !entry ||
        !expected.has(p.main) ||
        JSON.stringify(entry["calc:primary"]) !==
          JSON.stringify(entry[calcKey(p.main)])
      ) {
        mismatches.push(id + " primary");
        continue;
      }
      for (const role of ROLE_KEYS) {
        const cell = entry[calcKey(role)];
        if (!expected.has(role)) {
          if (cell && "value" in cell)
            mismatches.push(id + " unexpected " + role);
          continue;
        }
        if (
          !cell ||
          !("value" in cell) ||
          cell.scenario?.unlock !== unlock ||
          !(cell.value >= 0 && cell.value <= 100) ||
          !cell.factors?.length ||
          cell.factors.some((f) => f.count < 2 || !Number.isFinite(f.value))
        ) {
          mismatches.push(id + " " + role);
          continue;
        }
        if (role !== "damage") {
          const f = cell.factors[0],
            v = cell.impact;
          if (
            !v?.terms.length ||
            cell.factors.length !== 1 ||
            f.axis !== IMPACT_AXIS[role] ||
            cell.value !== f.percentile ||
            (role === "growth") !== !v.resource ||
            cell.output ||
            cell.damage
          ) {
            mismatches.push(id + " " + role + " trace");
            continue;
          }
          const base = v.terms.reduce((sum, t) => sum + t.value, 0);
          const product =
            v.modifiers.reduce((n, m) => n * m.value, base) *
            (v.resource?.cooldownFactor ?? 1) *
            (v.resource?.manaFactor ?? 1) *
            (v.aim?.value ?? 1);
          if (
            Math.abs(base - v.base) > 1e-8 ||
            Math.abs(product - f.value) > 1e-8 ||
            !Number.isFinite(product) ||
            [...v.terms, ...v.modifiers].some(
              (t) =>
                !IMPACT_LABELS[t.key] ||
                t.value < 0 ||
                !Number.isFinite(t.value) ||
                (IMPACT_LABELS[t.key].match(/\{\w+\}/g)?.length ?? 0) !==
                  (t.args?.length ?? 0),
            )
          )
            mismatches.push(id + " " + role + " adjusted value");
          continue;
        }
        damageCount++;
        const total = entry["calc:totalDamage"],
          dps = entry["calc:dps"],
          effective = entry["calc:effectiveDps"];
        const damage = cell.damage;
        if (
          !damage?.seconds ||
          damage.seconds < 1 ||
          !damage.parts?.length ||
          cell.factors.length !== 1 ||
          cell.factors[0].axis !== "adjustedOutput" ||
          !cell.output ||
          !("value" in total) ||
          !("value" in dps) ||
          !("value" in effective) ||
          total.value !== damage.total ||
          Math.abs(dps.value - total.value / damage.seconds) > 1e-8 ||
          effective.value !== damage.effectiveDps ||
          adjustedOutput(effective.value, cell.output) !==
            cell.factors[0].value ||
          "output" in effective ||
          cell.value !== cell.factors[0].percentile ||
          Math.abs(
            damage.parts.reduce((sum, p) => sum + p.raw, 0) - total.value,
          ) > 1e-8 ||
          Math.abs(
            damage.parts.reduce(
              (sum, p) =>
                sum +
                p.raw *
                  (p.type === "physical"
                    ? 1 / 1.9
                    : p.type === "magical"
                      ? 0.75
                      : 1),
              0,
            ) /
              damage.seconds -
              effective.value,
          ) > 1e-8
        )
          mismatches.push(id + " output");
      }
    }
    expect(mismatches, profile.patch).toEqual([]);
    // Independently reconstruct the full comparison population and its ties.
    for (const role of ROLE_KEYS) {
      const cohort = Object.values(scores).flatMap((row) => {
        const cell = row[calcKey(role)];
        return cell && "value" in cell ? [cell] : [];
      });
      const indexes = cohort.map((c) => c.factors![0].value);
      const percentiles = cohort.map((c) => {
        const f = c.factors![0];
        const lower = indexes.filter((v) => v < f.value).length;
        const equal = indexes.filter((v) => v === f.value).length;
        return {
          value: (100 * (lower + 0.5 * equal)) / indexes.length,
          count: indexes.length,
        };
      });
      expect(
        cohort.map((c) => ({ value: c.value, count: c.factors![0].count })),
      ).toEqual(percentiles);
    }
    // Two source types changed in 7.42. A cross-version cache hit would give
    // the wrong factor even if the numerator had been refreshed.
    const before742 = ["6918", "6944"].includes(profile.clientVersion);
    if (before742 || ["6993", "7028"].includes(profile.clientVersion)) {
      expect(scores.kez_raptor_dance["calc:effectiveDps"]).toMatchObject({
        value: expect.closeTo(before742 ? 600 : 900 / 1.9, 8),
        damage: { parts: [{ type: before742 ? "pure" : "physical" }] },
      });
      expect(scores.medusa_gorgon_grasp["calc:effectiveDps"]).toMatchObject({
        value: expect.closeTo(before742 ? 175 / 1.9 : 126, 8),
        damage: { parts: [{ type: before742 ? "physical" : "magical" }] },
      });
    }
    if (profile.datasetVersionId === catalogId) {
      expect([active.length, damageCount]).toEqual([752, 409]);
      const peers = [
        "skywrath_mage_arcane_bolt",
        "luna_lucent_beam",
        "lion_impale",
        "magnataur_reverse_polarity",
      ];
      const values = peers.map((id) => {
        expect(scores[id]["calc:effectiveDps"]).toMatchObject({ value: 225 });
        const cell = scores[id]["calc:damage"];
        return "value" in cell ? cell.value : NaN;
      });
      expect(values.every(Number.isFinite)).toBe(true);
      expect(new Set(values).size).toBe(peers.length);
      expect(values).toEqual([...values].sort((a, b) => b - a));
      expect(scores.ember_spirit_fire_remnant["calc:damage"]).toMatchObject({
        output: { mana: 150, interval: 35, recovery: "charge", cost: "linked" },
      });
      expect(scores.meepo_fling_release["calc:damage"]).toMatchObject({
        output: { mana: 40, interval: 10, recovery: "linked" },
      });
      const strict = await (
        await load("fixed", [...ROLE_KEYS.map(calcKey), "calc:primary"])
      ).json();
      expect(strict.calculationBasis).toBe("fixed");
      const rows = Object.values(strict.values) as Record<
        string,
        AbilityCalculation
      >[];
      const count = (key: string) =>
        rows.filter((row) => row[key] && "value" in row[key]).length;
      expect(count("calc:primary")).toBe(492);
      expect(
        Object.fromEntries(ROLE_KEYS.map((r) => [r, count(calcKey(r))])),
      ).toEqual({
        damage: 193,
        disable: 295,
        protect: 125,
        mobility: 113,
        intel: 34,
        forces: 39,
        empower: 90,
        growth: 24,
      });
      const single = await (await load("standard", ["calc:disable"])).json();
      expect(single.values.mirana_arrow).toEqual({
        "calc:disable": scores.mirana_arrow["calc:disable"],
      });
      expect((await load("unknown")).status()).toBe(400);
    }
  }
});

test("abilities: calculation columns are pinned to each version and can be fetched independently", async ({
  page,
  request,
}) => {
  const current = await reviewedRelease(request);
  const url = "/api/catalog/table-attributes?kind=ability&";
  const load = async (release: string) => {
    const manifest = await request.get(url + release);
    expect(manifest.ok()).toBeTruthy();
    const { resourceId } = await manifest.json();
    const post = (
      columns: string[],
      calculationLevel: unknown,
      resource = resourceId,
    ) =>
      request.post(url + release, {
        data: { columns, calculationLevel, resourceId: resource },
      });
    const single = await post(["calc:damage"], "max");
    expect(single.ok()).toBeTruthy();
    const result = await single.json();
    expect(result.calculationLevel).toBe("max");
    expect(Object.keys(result.values.chen_penitence)).toEqual(["calc:damage"]);
    const full = await (
      await post(
        [
          "calc:totalDamage",
          "calc:dps",
          "calc:effectiveDps",
          "calc:damage",
          "effect:damage",
        ],
        "max",
      )
    ).json();
    expect(full.values.chen_penitence["calc:damage"]).toEqual(
      result.values.chen_penitence["calc:damage"],
    );
    return {
      resourceId,
      post,
      value: full.values.chen_penitence["calc:totalDamage"].value,
    };
  };
  const a = await load(current);
  expect(a.value).toBe(240);
  expect((await a.post(["calc:damage"], 0)).status()).toBe(400);
  expect((await a.post(["calc:unknown"], "max")).status()).toBe(400);
  expect((await a.post(["calc:cycleDps"], "max")).status()).toBe(400);
  const history = (await (
    await request.get("/api/releases")
  ).json()) as ReleaseIndex;
  const past = history.releases.find(
    (r) => r.catalogId === "ff83d8f6-f828-4a50-a2d4-42f59624e671",
  );
  if (past) {
    const b = await load("release=" + encodeURIComponent(past.id));
    expect(b.value).toBe(200);
    expect((await a.post(["calc:damage"], "max", b.resourceId)).status()).toBe(
      409,
    );
  }
  await page.goto(
    "/abilities?lang=en&view=table&purpose=damage&q=penitence&" + current,
  );
  const table = page.locator("[data-entity-catalog-table]");
  await expect(table).toHaveAttribute("data-catalog-table-ready", "true");
  await expect(
    table.locator('th[data-catalog-column="calc:dps"]'),
  ).toContainText("Damage per second");
  await expect(
    table.locator('th[data-catalog-column="calc:effectiveDps"]'),
  ).toContainText("Effective DPS");
  await table.locator('[data-ability-score="damage"]').first().click();
  await expect(page.getByRole("tooltip")).toContainText("Percentile");
  await expect(page.getByRole("tooltip")).toContainText("Adjusted output");
  await expect(page.getByRole("tooltip")).toContainText("Score factors");
  await expect(page.getByRole("tooltip")).not.toContainText(/[\u4e00-\u9fff]/u);
  await page.screenshot({ path: "output/playwright/ability-rating-en.png" });
  await page.goto(
    "/abilities?lang=en&view=table&purpose=damage&q=starstorm&" + current,
  );
  await expect(table).toHaveAttribute("data-catalog-table-ready", "true");
  await table
    .locator(
      '[data-catalog-entity="mirana_starfall"] [data-table-column="calc:totalDamage"] button',
    )
    .click();
  await expect(page.getByRole("tooltip")).toContainText(
    "300 + 300 × 80% = 540",
  );
  await expect(page.getByRole("tooltip")).toContainText("both stars hit");
  await table.locator("[data-ability-calculations] summary").click();
  await expect(table.locator("[data-ability-calculations]")).toContainText(
    "percentile of this adjusted output",
  );
  await expect(table.locator("[data-ability-calculations]")).not.toContainText(
    /[\u4e00-\u9fff]/u,
  );
});

test("abilities: table puts the selected role's values first and keeps custom settings per role", async ({
  page,
  request,
}) => {
  const release = await reviewedRelease(request);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text().slice(0, 500));
  });
  const url = "/abilities?lang=zh-CN&view=table&" + release;
  await page.setViewportSize({ width: 1500, height: 820 });
  await page.goto(url + "&purpose=damage");
  const table = page.locator("[data-entity-catalog-table]");
  const keys = () =>
    table
      .locator("thead th[data-catalog-column]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-catalog-column")),
      );
  const ready = () =>
    expect(table).toHaveAttribute("data-catalog-table-ready", "true");
  const row = (name: string) =>
    table.locator(`tr[data-catalog-entity="${name}"]`);
  await ready();
  expect((await keys()).slice(0, 8)).toEqual([
    "entity",
    "calc:damage",
    "calc:dps",
    "calc:effectiveDps",
    "calc:totalDamage",
    "purpose",
    "effect:damage",
    "effect:dps",
  ]);
  expect((await keys()).at(-1)).toBe("description");
  const impact = row("bex_cosmic_horrors").locator(
    '[data-ability-field="impact_damage"]',
  );
  await expect(impact).toContainText("50 / 75 / 100 / 125");
  await expect(impact.locator("a")).toHaveAttribute(
    "href",
    /ability~bex_cosmic_horrors~impact_damage/,
  );
  await expect(
    row("bex_eldritch_grasp").locator(
      '[data-ability-field="damage_per_second"]',
    ),
  ).toContainText("10 / 15 / 20 / 25");
  await expect(
    row("bex_eldritch_grasp").locator('[data-ability-field="pull_damage"]'),
  ).toContainText("60 / 90 / 120 / 150");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: "output/playwright/ability-columns-damage.png",
  });
  const chooser = page.locator("[data-catalog-column-settings] summary");
  await chooser.click();
  const options = page.locator(
    "[data-catalog-column-settings] [data-column-key]",
  );
  expect(
    await options.evaluateAll((nodes) =>
      nodes.slice(0, 4).map((node) => node.getAttribute("data-column-key")),
    ),
  ).toEqual((await keys()).slice(0, 4));
  await page.locator('[data-column-key="AbilityManaCost"]').uncheck();
  await page.keyboard.press("Escape");
  const role = (name: string) =>
    page
      .locator(`[data-purpose-controls] [data-purpose-role="${name}"]`)
      .first();
  await role("disable").click();
  await expect(
    table.locator('th[data-catalog-column="effect:control"]'),
  ).toBeVisible();
  await ready();
  expect((await keys()).slice(1, 9)).toEqual([
    "calc:damage",
    "calc:disable",
    "calc:dps",
    "calc:effectiveDps",
    "calc:totalDamage",
    "purpose",
    "effect:damage",
    "effect:control",
  ]);
  await role("damage").click();
  await expect(
    table.locator('th[data-catalog-column="effect:damage"]'),
  ).toHaveCount(0);
  await ready();
  expect(await keys()).toContain("AbilityManaCost");
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: "output/playwright/ability-columns-disable.png",
  });
  await page.goto(url + "&purpose=damage");
  await ready();
  expect(await keys()).not.toContain("AbilityManaCost");
  await page.getByRole("button", { name: "重置表格", exact: true }).click();
  await expect(
    table.locator('th[data-catalog-column="AbilityManaCost"]'),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "output/playwright/ability-columns-phone.png",
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});

test("abilities: each purpose opens its own comparison columns and keeps the raw fields accessible", async ({
  page,
  request,
}) => {
  const release = await reviewedRelease(request);
  await page.setViewportSize({ width: 1440, height: 750 });
  const table = page.locator("[data-entity-catalog-table]");
  const keys = () =>
    table
      .locator("thead th[data-catalog-column]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-catalog-column")),
      );
  const url = "/abilities?view=table&lang=zh-CN&" + release;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text().slice(0, 500));
  });
  await page.goto(url);
  await expect(table).toHaveAttribute("data-catalog-table-ready", "true");
  expect((await keys()).slice(0, 4)).toEqual([
    "entity",
    "category",
    "effect:primary",
    "purpose",
  ]);
  const first = table.locator('button[aria-label="展开效果说明"]').first();
  await first.click();
  await expect(
    table.locator('button[aria-label="收起效果说明"]').first(),
  ).toHaveAttribute("aria-expanded", "true");
  for (const [role, column] of [
    ["protect", "heal"],
    ["mobility", "movement"],
    ["intel", "vision"],
    ["forces", "count"],
    ["empower", "attack"],
    ["growth", "growth"],
  ]) {
    await page
      .locator(`[data-purpose-controls] [data-purpose-role="${role}"]`)
      .first()
      .click();
    await expect(
      table.locator(`thead th[data-catalog-column="effect:${column}"]`),
    ).toBeVisible();
    await expect(table).toHaveAttribute("data-catalog-table-ready", "true");
    expect((await keys()).slice(0, 3)).toEqual([
      "entity",
      "calc:" + role,
      "effect:" + column,
    ]);
    await expect(
      table.locator(`thead th[data-catalog-column="effect:${column}"]`),
    ).toBeInViewport();
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: `output/playwright/ability-columns-${role}.png`,
    });
    await page
      .locator(`[data-purpose-controls] [data-purpose-role="${role}"]`)
      .first()
      .click();
    await expect(
      table.locator('thead th[data-catalog-column="effect:primary"]'),
    ).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("abilities: keep the headers and a second-block skill preview when attribute values arrive", async ({
  page,
  request,
}) => {
  const release = await reviewedRelease(request);
  let resume!: () => void;
  const gate = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route(
    "**/api/catalog/table-attributes?*",
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  const pending = page.waitForRequest("**/api/catalog/table-attributes?*");
  await page.goto("/abilities?lang=zh-CN&view=table&purpose=damage&" + release);
  await pending;
  const table = page.locator("[data-entity-catalog-table]");
  const damage = table.locator('thead th[data-catalog-column="effect:damage"]');
  const sort = damage.getByRole("button", { name: /排序/ }).first();
  const headings = () =>
    table
      .locator("thead th[data-catalog-column]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-catalog-column")),
      );
  const before = await headings();
  const rows = table.locator("tr[data-catalog-entity]");
  const skill = rows.nth(26).locator('a[href^="/abilities/"]').first();
  const preview = page.getByRole("tooltip");
  let name = "";
  try {
    await expect(damage).toBeInViewport();
    await expect(sort).toBeDisabled();
    await rows.nth(23).scrollIntoViewIfNeeded();
    await expect(skill).toHaveAttribute("data-interactive-ready", "true");
    await skill.scrollIntoViewIfNeeded();
    name = await skill.innerText();
    await skill.focus();
    await expect(preview).toContainText(name);
    expect(before.slice(0, 8)).toEqual([
      "entity",
      "calc:damage",
      "calc:dps",
      "calc:effectiveDps",
      "calc:totalDamage",
      "purpose",
      "effect:damage",
      "effect:dps",
    ]);
  } finally {
    resume();
  }
  await expect(table).toHaveAttribute("data-catalog-table-ready", "true");
  await expect(sort).toBeEnabled();
  expect(await headings()).toEqual(before);
  await expect(skill).toBeFocused();
  await expect(skill).toBeInViewport();
  await expect(preview).toContainText(name);
});

test("abilities: compared values retain their labels, sort the complete selection and respect the pinned release", async ({
  page,
  request,
}) => {
  const release = await reviewedRelease(request);
  const url = "/abilities?view=table&purpose=damage&" + release;
  await page.goto(url + "&lang=zh-CN");
  const table = page.locator("[data-entity-catalog-table]");
  await expect(table).toHaveAttribute("data-catalog-table-ready", "true");
  const column = table.locator('thead th[data-catalog-column="effect:damage"]');
  const sort = column.getByRole("button", { name: /排序/ }).first();
  await sort.click();
  await expect(column).toHaveAttribute("aria-sort", "ascending");
  const first = table
    .locator("tr[data-catalog-entity]")
    .first()
    .locator('[data-table-column="effect:damage"] a')
    .first();
  await expect(first).toHaveText("0");
  await sort.click();
  await expect(column).toHaveAttribute("aria-sort", "descending");
  const high = await first.innerText();
  expect(parseFloat(high)).toBeGreaterThan(200);
  await page.reload();
  await expect(column).toHaveAttribute("aria-sort", "descending");
  await expect(first).toHaveText(high);
  await page.goto(url + "&lang=en&q=cosmic");
  const impact = page.locator(
    '[data-catalog-entity="bex_cosmic_horrors"] [data-ability-field="impact_damage"]',
  );
  await expect(impact).toContainText(/impact damage/i);
  await expect(impact).toContainText("50 / 75 / 100 / 125");
  await page.goto(
    "/abilities?lang=zh-CN&view=table&purpose=growth&q=腐肉堆积&" + release,
  );
  await expect(
    page.locator('[data-ability-field="flesh_heap_strength_buff_amount"]'),
  ).toContainText("每层额外力量");
  await expect(
    page.locator('[data-ability-field="flesh_heap_strength_buff_amount"] a'),
  ).toHaveText("2");
});

test("abilities: effect preferences and cached values stay with the chosen columns and release", async ({
  page,
  request,
}) => {
  const current = await reviewedRelease(request);
  const url = "/abilities?view=table&lang=zh-CN&";
  const table = page.locator("[data-entity-catalog-table]");
  const ready = () =>
    expect(table).toHaveAttribute("data-catalog-table-ready", "true");
  const column = (key: string) =>
    table.locator(`thead th[data-catalog-column="${key}"]`);
  await page.goto(url + "tag=tag.0014&" + current);
  await ready();
  await expect(column("effect:root")).toBeInViewport();
  await page.locator("[data-catalog-column-settings] summary").click();
  await page.locator('[data-column-key="AbilityCooldown"]').uncheck();
  await page.keyboard.press("Escape");
  await page.goto(url + "purpose=disable&" + current);
  await ready();
  await expect(column("effect:control")).toBeInViewport();
  await expect(column("AbilityCooldown")).toHaveCount(1);
  await expect(column("effect:root")).toHaveCount(0);
  await page.goBack();
  await ready();
  await expect(column("effect:root")).toBeInViewport();
  await expect(column("AbilityCooldown")).toHaveCount(0);
  const response = await request.get("/api/releases");
  const index = (await response.json()) as ReleaseIndex;
  const old = index.releases.find(
    (r) => r.catalogId === "ff83d8f6-f828-4a50-a2d4-42f59624e671",
  );
  if (!old) return;
  const damage = table.locator(
    '[data-catalog-entity="chen_penitence"] [data-table-column="effect:damage"] a',
  );
  for (const [release, value] of [
    [current, "60 / 120 / 180 / 240"],
    ["release=" + encodeURIComponent(old.id), "50 / 100 / 150 / 200"],
    [current, "60 / 120 / 180 / 240"],
  ]) {
    await page.goto(url + "purpose=damage&q=赎罪&" + release);
    await ready();
    await expect(damage).toHaveText(value);
    await expect(damage).toHaveAttribute(
      "href",
      /ability~chen_penitence~damage/,
    );
  }
});

test("abilities: mobile filters keep the table within reach", async ({
  page,
  request,
}) => {
  const release = await reviewedRelease(request);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/abilities?view=table&lang=zh-CN&" + release);
  const table = page.locator("[data-entity-catalog-table]");
  await expect(table).toHaveAttribute("data-catalog-table-ready", "true");
  const heading = table.locator("thead");
  await expect(
    page.locator("[data-purpose-controls] [data-purpose-role]"),
  ).toHaveCount(8);
  await expect(
    page.getByRole("combobox", { name: "强度排序" }),
  ).toBeInViewport();
  await page.screenshot({
    path: "output/playwright/ability-mobile-controls.png",
  });
  await page.evaluate(() => window.scrollTo(0, 350));
  const first = heading.locator("[data-table-header-content]").first();
  await expect(first).toHaveAttribute("data-table-pinned", "");
  await page.goto(
    "/abilities?tag=tag.0014&path=units&metric=stun&lang=zh-CN&" + release,
  );
  await expect(page.locator("[data-strength-context]")).toContainText(
    "入榜 0 / 候选 1",
  );
  const reasons = page.locator("[data-strength-exclusions]");
  await reasons.locator("summary").click();
  await expect(reasons).toContainText("没有对应的基础效果标签 · 1");
  await choose(page, "强度排序", "单次缠绕");
  await expect(page.locator("[data-strength-context]")).toContainText(
    "入榜 1 / 候选 1",
  );
  await expect(page.locator("[data-strength-rank]").first()).toContainText(
    "2.5 秒",
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
