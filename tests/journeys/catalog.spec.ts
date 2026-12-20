import type { ReleaseIndex } from "@/domain/releases";
import { expect, test } from "../e2e/test-fixture";

for (const [route, name, term, hint] of [
  ["heroes", "搜索英雄", "am", "别称 AM"],
  ["abilities", "搜索技能", "blink", "驱散等机制"],
] as const) {
  test(`${route}: keep the search field in place while typing`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1546, height: 900 });
    await page.goto(`/${route}?lang=zh-CN`);
    await expect(page.getByRole("button", { name: "网格视图" })).toBeEnabled();
    const field = page.getByRole("textbox", { name, exact: true });
    await field.focus();
    const before = await field.boundingBox();
    expect(before).not.toBeNull();
    await field.fill(term);
    await expect(page.locator("[data-live-results]")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await expect(page.locator("form").getByText(hint)).toBeVisible();
    await expect(field).toBeFocused();
    expect(await field.boundingBox()).toEqual(before);
    await page.getByRole("button", { name: /^清除(?: 1|全部)$/ }).click();
    await expect(field).toHaveValue("");
    await expect(page.locator("form").getByText(hint)).toBeHidden();
    await expect(field).toBeFocused();
    expect(await field.boundingBox()).toEqual(before);
  });
}

// Read-only journeys work against the user's current data. Fixed numerical
// fixture checks are added by CI / --fixture without resetting development data.
for (const entity of ["heroes", "abilities"] as const) {
  test(`${entity}: query, filter and open a detail`, async ({
    page,
    request,
  }) => {
    const response = await request.get(`/api/catalog/${entity}`);
    expect(response.ok()).toBe(true);
    expect(response.headers()["x-medota2-environment-verification"]).toBe(
      "verified",
    );
    const data = await response.json();
    if (process.env.MEDOTA2_EXPECTED_DATA_VERSION) {
      expect(`${data.datasetVersionId}:${data.assetDatasetVersionId}`).toBe(
        process.env.MEDOTA2_EXPECTED_DATA_VERSION,
      );
    }
    const releases = await request.get("/api/releases");
    expect(releases.ok()).toBe(true);
    const index = (await releases.json()) as ReleaseIndex;
    const selected = index.releases.find((r) => r.id === index.defaultRelease);
    expect(selected).toBeTruthy();
    // Full-list scrolling has its own journey; navigation uses a known entity
    // on both the fixture and the current Catalog.
    await page.goto(`/${entity}?q=antimage`);
    await expect(
      page.getByRole("button", { name: "网格视图", exact: true }),
    ).toBeEnabled();
    const link = page.locator(`a[href^="/${entity}/"]`).first();
    await expect(link).toBeVisible();
    const icon = link.locator("img").first();
    await expect(icon).toBeVisible();
    await expect
      .poll(() =>
        icon.evaluate(
          (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
        ),
      )
      .toBe(true);
    const iconUrl = await icon.evaluate(
      (image: HTMLImageElement) => image.currentSrc,
    );
    const asset = await request.get(iconUrl);
    expect(asset.ok()).toBe(true);
    expect(asset.headers()["content-type"]).toMatch(/^image\//);
    if (process.env.MEDOTA2_SHARED_WEB === "1") {
      const workbench = await request
        .get("/api/development")
        .then((response) => response.json());
      if (workbench.dataSource === "local-review") {
        expect(asset.headers()["x-medota2-asset-source"]).toMatch(
          /^(exact|alias)$/,
        );
        expect(asset.headers()["x-medota2-asset-path"]).not.toMatch(
          /^generated\//,
        );
      }
    }
    const href = await link.getAttribute("href");
    expect(href).toBeTruthy();
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/${entity}/[^?]+`));
    await expect(page.locator("h1")).toBeVisible();
    await page.goto(`/${entity}?q=antimage`);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator(`a[href^="/${entity}/"]`).first()).toBeVisible();
  });
}

test("heroes: fixed fixture has the known movement speed", async ({
  request,
  page,
}) => {
  test.skip(
    process.env.MEDOTA2_SHARED_WEB === "1",
    "Known values use the reusable fixture database.",
  );
  const response = await request.get("/api/catalog/heroes?q=antimage");
  expect(response.ok()).toBe(true);
  const body = await response.json();
  expect(body.items).toHaveLength(1);
  expect(body.items[0].internalName).toBe("npc_dota_hero_antimage");
  expect(Number(body.items[0].movementSpeed)).toBe(310);
  // Detail includes the stored scalar, so this covers parse → persistence → render.
  await page.goto("/heroes/antimage");
  const speed = page.locator('[data-hero-stat="movementSpeed"]');
  await expect(speed).toHaveText("310");
});

test("heroes: adjustable levels, overview layout and introduction tooltip", async ({
  page,
}) => {
  await page.goto("/heroes/antimage");
  const heroLevel = page.getByRole("slider", {
    name: "英雄等级",
    exact: true,
  });
  await expect(heroLevel).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "英雄详情" })
      .getByRole("link", { name: "属性", exact: true }),
  ).toHaveCount(0);
  const strength = page.locator('[data-hero-attribute="strength"]');
  const initialStrength = await strength.innerText();
  const health = page.locator('[data-hero-stat="health"]');
  const mana = page.locator('[data-hero-stat="mana"]');
  const damage = page.locator('[data-hero-stat="damageMin"]');
  const healthBar = page.locator('[data-hero-stat-fill="health"]');
  const initialHealth = await health.innerText();
  const initialMana = await mana.innerText();
  const initialDamage = await damage.innerText();
  // Synthetic fixtures do not claim a reviewed real-game source commit.
  if (process.env.MEDOTA2_SHARED_WEB === "1")
    await expect(health).not.toHaveText("—");
  const calculated = initialHealth !== "—";
  const initialBar = calculated ? await healthBar.getAttribute("style") : null;

  await heroLevel.focus();
  await heroLevel.press("End");
  await expect(heroLevel).toHaveValue("30");
  await expect(strength).not.toHaveText(initialStrength);
  if (calculated) {
    await expect(health).not.toHaveText(initialHealth);
    await expect(mana).not.toHaveText(initialMana);
    await expect(damage).not.toHaveText(initialDamage);
    const regeneration = page.locator('[data-hero-stat-regen="health"]');
    await expect(regeneration).toBeVisible();
    // CSS serializes percentages to fewer digits than the pure model. Check
    // rendered edges within two 1/64px layout units, after the transition.
    await expect
      .poll(() =>
        regeneration.evaluate((element) => {
          const segment = element.getBoundingClientRect();
          const meter = element.parentElement!.getBoundingClientRect();
          return Math.abs(segment.right - meter.right);
        }),
      )
      .toBeLessThanOrEqual(1 / 32);
    expect(
      await regeneration.evaluate(
        (element) => element.getBoundingClientRect().width,
      ),
    ).toBeGreaterThan(0);
    expect(await healthBar.getAttribute("style")).not.toBe(initialBar);
  }

  const intro = page.getByRole("button", { name: "英雄介绍", exact: true });
  await intro.hover();
  await expect(page.getByRole("tooltip")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  const blink = page.locator("#skill-antimage_blink");
  await expect(blink).toContainText("最高等级 4");
  const cooldown = blink.getByRole("link", { name: /^冷却 / });
  const manaCost = blink.getByRole("link", { name: /^魔法消耗 / });
  await expect(cooldown.locator("svg")).toHaveCount(1);
  await expect(cooldown.locator("svg.lucide-timer-reset")).toBeVisible();
  await expect(manaCost.locator("svg")).toHaveCount(1);
  await expect(manaCost.locator("svg.lucide-droplet")).toBeVisible();
  for (const cost of [cooldown, manaCost]) {
    expect(
      await cost.evaluate((element) => {
        const icon = element.querySelector("svg")!.getBoundingClientRect();
        const text = element.lastElementChild!.getBoundingClientRect();
        return Math.abs(icon.y + icon.height / 2 - text.y - text.height / 2);
      }),
    ).toBeLessThanOrEqual(1);
  }
  const initialCooldown = await cooldown.innerText();
  await blink.getByRole("radio", { name: "4", exact: true }).check();
  await blink.getByRole("radio", { name: "4", exact: true }).press("ArrowLeft");
  await expect(
    blink.getByRole("radio", { name: "3", exact: true }),
  ).toBeChecked();
  await blink
    .getByRole("radio", { name: "3", exact: true })
    .press("ArrowRight");
  await expect(
    blink.getByRole("radio", { name: "4", exact: true }),
  ).toBeChecked();
  await expect(cooldown).toHaveText(initialCooldown);
  await expect(cooldown.locator('[data-selected="true"]')).toHaveCount(1);
  if (process.env.MEDOTA2_SHARED_WEB !== "1")
    await expect(cooldown).toContainText("6 秒");
  await page.setViewportSize({ width: 1280, height: 900 });
  const headerBox = await page.locator(".hero-stage").boundingBox();
  const statsBox = await page.locator("#stats").boundingBox();
  const talentsBox = await page.locator("#talents").boundingBox();
  const inventoryBox = await page.locator("#inventory").boundingBox();
  expect(talentsBox!.x).toBeGreaterThanOrEqual(headerBox!.x);
  expect(talentsBox!.y).toBeGreaterThan(headerBox!.y);
  expect(talentsBox!.y + talentsBox!.height).toBeLessThanOrEqual(
    headerBox!.y + headerBox!.height,
  );
  expect(inventoryBox!.x).toBeGreaterThan(headerBox!.x + headerBox!.width);
  expect(statsBox!.x).toBeGreaterThan(inventoryBox!.x + inventoryBox!.width);
  const talentLinks = page.locator('#talents a[href^="/abilities/"]');
  if (process.env.MEDOTA2_SHARED_WEB === "1") {
    await expect(talentLinks).toHaveCount(8);
  } else {
    // The fixed VPK defines one talent; seven unavailable slots stay explicit.
    await expect(talentLinks).toHaveCount(1);
    await expect(talentLinks).toHaveAttribute(
      "href",
      /^\/abilities\/special_bonus_unique_antimage_fixture\?/,
    );
    await expect(
      page.locator("#talents").getByText("天赋说明待补充", { exact: true }),
    ).toHaveCount(7);
  }
  await expect(
    page
      .getByRole("navigation", { name: "英雄详情" })
      .getByRole("link", { name: "天赋树", exact: true }),
  ).toHaveCount(0);
  await heroLevel.press("Home");
  await expect(heroLevel).toHaveValue("1");
  await expect(strength).toHaveText(initialStrength);
  await expect(health).toHaveText(initialHealth);
  await expect(mana).toHaveText(initialMana);
  await expect(damage).toHaveText(initialDamage);
  await heroLevel.press("ArrowRight");
  await expect(heroLevel).toHaveValue("2");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  const mobileHeader = await page.locator(".hero-stage").boundingBox();
  const mobileStats = await page.locator("#stats").boundingBox();
  const mobileTalents = await page.locator("#talents").boundingBox();
  const mobileInventory = await page.locator("#inventory").boundingBox();
  expect(mobileTalents!.y).toBeGreaterThan(mobileHeader!.y);
  expect(mobileTalents!.y + mobileTalents!.height).toBeLessThanOrEqual(
    mobileHeader!.y + mobileHeader!.height,
  );
  expect(mobileInventory!.y).toBeGreaterThan(
    mobileHeader!.y + mobileHeader!.height,
  );
  expect(mobileStats!.y).toBeGreaterThan(
    mobileInventory!.y + mobileInventory!.height,
  );
});

test("heroes: scrolling skills reveals the current shortcut in both directions", async ({
  page,
}) => {
  test.skip(
    process.env.MEDOTA2_SHARED_WEB !== "1",
    "Invoker's full spellbook uses the real Catalog.",
  );
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/heroes/invoker?lang=zh-CN");
  const nav = page.getByRole("navigation", { name: "英雄详情" });
  const rail = nav.getByRole("group", { name: "英雄技能" });
  const current = rail.locator('[aria-current="location"]');
  await expect(current).toHaveCount(0);
  const first = rail.getByRole("link").first();
  const last = rail.getByRole("link").last();
  await expect(first).toBeInViewport();
  await expect(last).not.toBeInViewport();
  for (let index = 0; index < 3; index++) {
    const shortcut = rail.getByRole("link").nth(index);
    const hash = await shortcut.getAttribute("href");
    const thumbnail = shortcut.locator("img");
    const card = page.locator(`${hash} [data-ability-header] img`);
    await expect(thumbnail).toHaveAttribute("loading", "eager");
    await expect(card).toHaveAttribute("loading", "eager");
    const source = (img: HTMLImageElement) =>
      img.complete && img.naturalWidth ? img.currentSrc : "";
    await expect.poll(() => thumbnail.evaluate(source)).not.toBe("");
    const url = await thumbnail.evaluate(source);
    await expect.poll(() => card.evaluate(source)).toBe(url);
  }
  const facets = nav.locator('a[href="#facets"]');
  const x = (await facets.boundingBox())!.x;
  for (const shortcut of [first, last, first]) {
    const hash = (await shortcut.getAttribute("href"))!;
    const y = await page.locator(hash).evaluate((card) => {
      window.scrollBy(0, card.getBoundingClientRect().top - 80);
      return window.scrollY;
    });
    await expect(current).toHaveAttribute("href", hash);
    await expect(shortcut).toBeInViewport({ ratio: 1 });
    expect((await facets.boundingBox())!.x).toBe(x);
    expect(await page.evaluate(() => window.scrollY)).toBe(y);
  }
  // Dragging the scrollbar fires no wheel event. The clicked card can still
  // be visible below the current one after scrolling back.
  const second = rail.getByRole("link").nth(1);
  await second.click();
  await expect(second).toHaveAttribute("aria-current", "location");
  await page.evaluate(() => window.scrollBy(0, -300));
  await expect(first).toHaveAttribute("aria-current", "location");
  await facets.click();
  await expect(current).toHaveCount(0);
});

test("heroes: real talent selection raises level and changes the correct stats", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.MEDOTA2_SHARED_WEB !== "1",
    "Axe's reviewed talent values use the pinned real Catalog.",
  );
  await page.goto(await reviewedHeroUrl(request, "axe"));
  const level = page.getByRole("slider", { name: "英雄等级", exact: true });
  const strength = page.getByRole("button", { name: "+15 力量", exact: true });
  const helix = page.getByRole("button", {
    name: "+40 反击螺旋伤害",
    exact: true,
  });
  const health = page.locator('[data-hero-stat="health"]');
  const damage = page.locator('[data-hero-stat="damageMin"]');
  const highTier = page.getByRole("button", {
    name: "+85 狂战士之吼范围",
    exact: true,
  });
  // Semantic links are independent of the talent's selection surface.
  const hunger = page
    .locator("#talents")
    .getByRole("link", { name: "战斗饥渴", exact: true })
    .first();
  await expect(hunger).toHaveAttribute("data-interactive-ready", "true");
  await hunger.hover();
  await expect(page.getByRole("tooltip")).toContainText("激怒一个敌方单位");
  await expect(page.locator("#skill-axe_battle_hunger")).toHaveCount(1);
  await hunger.click();
  await expect(page).toHaveURL(/#skill-axe_battle_hunger$/);
  await expect(level).toHaveValue("1");
  await expect(highTier).toHaveAttribute("aria-pressed", "false");
  const target = await page.locator("#skill-axe_battle_hunger").boundingBox();
  expect(target!.y).toBeGreaterThanOrEqual(0);
  expect(target!.y).toBeLessThan(150);
  await page.keyboard.press("Escape");
  const strengthReference = page
    .locator("#talents")
    .getByRole("link", { name: "力量", exact: true });
  await strengthReference.hover();
  await expect(page.getByRole("tooltip")).toContainText(
    "每点力量加 22 生命上限、0.1 生命恢复/秒",
  );
  await page.keyboard.press("Escape");
  const behavior = page
    .locator(
      '#skill-axe_berserkers_call a[href*="/attributes/ability-behavior"]',
    )
    .first();
  await expect(behavior).toHaveText("施放方式与行为");
  await behavior.hover();
  await expect(page.getByRole("tooltip").locator("strong").first()).toHaveText(
    "施放方式与行为",
  );
  await page.keyboard.press("Escape");
  const facet = page.locator("#facets");
  const removed = facet.locator("details .facet-panel").first();
  const toggle = facet.locator("summary");
  await expect(toggle).toBeVisible();
  await expect(removed).toBeHidden();
  await toggle.click();
  await expect(removed).toBeVisible();
  await toggle.press("Space");
  await expect(removed).toBeHidden();
  await toggle.press("Enter");
  await expect(removed).toBeVisible();
  await facet.getByRole("link", { name: "护甲", exact: true }).first().hover();
  await expect(page.getByRole("tooltip")).toContainText("负护甲会增伤");
  await page.keyboard.press("Escape");
  const facetAbility = facet
    .getByRole("link", { name: "狂战士之吼", exact: true })
    .first();
  await facetAbility.focus();
  await expect(page.getByRole("tooltip")).toContainText(
    "斧王嘲讽附近的敌方单位",
  );
  await expect(page.getByRole("tooltip")).toHaveCSS("width", "500px");
  await facetAbility.press("Enter");
  await expect(page).toHaveURL(/#skill-axe_berserkers_call$/);
  await page.keyboard.press("Escape");
  await highTier.click({ position: { x: 3, y: 3 } });
  await expect(level).toHaveValue("25");
  await expect(highTier).toHaveAttribute("aria-pressed", "true");
  await highTier.click({ position: { x: 3, y: 3 } });
  await expect(highTier).toHaveAttribute("aria-pressed", "false");
  await level.press("Home");
  await strength.click({ position: { x: 3, y: 3 } });
  await expect(level).toHaveValue("20");
  await expect(health).toHaveText("2128.6");
  await expect(damage).toHaveText("122.3 – 126.3");
  await helix.click({ position: { x: 3, y: 3 } });
  await expect(strength).toHaveAttribute("aria-pressed", "false");
  await expect(health).toHaveText("1798.6");
  await expect(damage).toHaveText("107.3 – 111.3");
  await expect(page.locator("#talents")).toContainText(
    "见技能卡，未计入基础面板",
  );
  await level.press("End");
  await strength.click({ position: { x: 3, y: 3 } });
  await expect(helix).toHaveAttribute("aria-pressed", "true");
  await expect(strength).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "清除选择", exact: true }).click();
  await expect(strength).toHaveAttribute("aria-pressed", "false");
  await expect(helix).toHaveAttribute("aria-pressed", "false");
  await strength.press("Enter");
  await expect(strength).toHaveAttribute("aria-pressed", "true");
  await level.press("Home");
  await expect(strength).toHaveAttribute("aria-pressed", "false");
  await expect(health).toHaveText("670");
  await expect(damage).toHaveText("56 – 60");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("heroes: talent modifiers follow skill level and revert on deselection", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.MEDOTA2_SHARED_WEB !== "1",
    "Uses Axe's pinned real Catalog modifiers.",
  );
  await page.goto(await reviewedHeroUrl(request, "axe"));
  const card = page.locator("#skill-axe_counter_helix");
  const damage = card.locator('[data-ability-value="damage"] dd');
  const talent = page.getByRole("button", {
    name: "+40 反击螺旋伤害",
    exact: true,
  });
  await expect(damage).toHaveText("100 / 120 / 140 / 160");
  await expect(damage.locator('[data-selected="true"]')).toHaveCount(0);
  const skillLevel = card.getByRole("radio", {
    name: "1",
    exact: true,
  });
  await expect(
    card.getByRole("radiogroup", { name: "当前等级", exact: true }),
  ).toHaveAttribute("data-interactive-ready", "true");
  await skillLevel.check();
  await talent.click({ position: { x: 3, y: 3 } });
  await expect(damage).toHaveText("140 / 160 / 180 / 200");
  await expect(damage.locator('[data-selected="true"]')).toHaveText("140");
  await expect(card.locator("[data-applied-talents]")).toContainText(
    "+40 反击螺旋伤害",
  );
  await card.getByRole("radio", { name: "4", exact: true }).check();
  await expect(damage.locator('[data-selected="true"]')).toHaveText("200");
  await talent.click({ position: { x: 3, y: 3 } });
  await expect(damage.locator('[data-selected="true"]')).toHaveText("160");
  await expect(card.locator("[data-applied-talents]")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await talent.click({ position: { x: 3, y: 3 } });
  await expect(damage.locator('[data-selected="true"]')).toHaveText("200");
  await page
    .getByRole("slider", { name: "英雄等级", exact: true })
    .press("Home");
  await expect(damage).toHaveText("100 / 120 / 140 / 160");
  await expect(damage.locator('[data-selected="true"]')).toHaveText("100");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("heroes and abilities: inline skill and object previews follow the same patch", async ({
  page,
  request,
}) => {
  const index: ReleaseIndex = await (await request.get("/api/releases")).json();
  const release = index.releases.find((r) => r.patch === "7.42a");
  test.skip(!release, "Requires Earthshaker's 7.42a spellbook.");
  const query = "?lang=zh-CN&release=" + release!.id;
  await page.goto("/heroes/earthshaker" + query);
  const facets = page.locator('nav a[href="#facets"]');
  await expect(facets).toHaveAccessibleDescription("当前版本无生效命石");
  await expect(facets).toHaveCSS("color", "rgb(116, 118, 125)");
  await facets.click();
  await expect(facets).toHaveAttribute("aria-current", "location");
  await expect(facets).toHaveCSS("color", "rgb(116, 118, 125)");
  await expect(page.locator("#facets summary")).toBeInViewport();
  const icons = page.locator(
    "#skill-earthshaker_slugger .game-description a img",
  );
  await expect(icons).toHaveCount(2);
  for (const width of [1530, 390]) {
    await page.setViewportSize({ width, height: 850 });
    const [skill, hero] = await icons.evaluateAll((images) =>
      images.map((image) => {
        const icon = image.getBoundingClientRect();
        const link = image.closest("a")!;
        const name = document.createRange();
        name.selectNodeContents(
          document.createTreeWalker(link, NodeFilter.SHOW_TEXT).nextNode()!,
        );
        const text = name.getClientRects()[0];
        return {
          height: icon.height,
          width: icon.width,
          top: icon.top,
          fontSize: parseFloat(getComputedStyle(link).fontSize),
          offset: icon.top + icon.height / 2 - text.top - text.height / 2,
        };
      }),
    );
    expect(hero.height).toBeCloseTo(hero.fontSize, 1);
    expect(hero.width).toBeGreaterThan(hero.height);
    expect(hero.height).toBeCloseTo(skill.height, 1);
    expect(hero.top).toBeCloseTo(skill.top, 1);
    expect(Math.abs(hero.offset)).toBeLessThan(1);
  }
  await page.setViewportSize({ width: 1530, height: 850 });
  const fissure = page.locator("#skill-earthshaker_fissure");
  const shard = fissure.locator('[data-upgrade-effect="shard"]');
  const popup = page.getByRole("tooltip");
  const trigger = shard.locator('a[href="#skill-earthshaker_fissure"]').first();
  await trigger.hover();
  await expect(popup).toHaveCSS("width", "500px");
  await expect(
    popup.getByRole("heading", { name: "沟壑", exact: true }),
  ).toBeVisible();
  const self = popup
    .first()
    .locator('.game-description a[href="#skill-earthshaker_fissure"]')
    .first();
  await self.focus();
  await expect(popup).toHaveCount(1);
  await popup
    .first()
    .locator('a[href="#skill-earthshaker_aftershock"]')
    .first()
    .focus();
  await expect(popup).toHaveCount(2);
  await expect(
    popup.last().getByRole("heading", { name: "余震", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  for (const [scope, href, name] of [
    [shard, "/heroes/earthshaker", "撼地者"],
    [shard, "/attributes/cooldown", "冷却时间"],
    [fissure, "/items/item_sphere", "林肯法球"],
    [
      page.locator("#skill-earthshaker_slugger"),
      "#skill-earthshaker_enchant_totem",
      "强化图腾",
    ],
  ] as const) {
    const link = scope.locator(`a[href^="${href}"]`).first();
    await link.hover();
    await expect(popup).toContainText(name);
    await page.keyboard.press("Escape");
  }
  await page.setViewportSize({ width: 390, height: 810 });
  await page.goto("/abilities/earthshaker_fissure" + query);
  const related = shard
    .locator('a[href^="/abilities/earthshaker_aftershock"]')
    .first();
  await expect(related).toHaveAttribute("data-interactive-ready", "true");
  await related.focus();
  await expect(popup).toHaveCSS("width", "374px");
  await expect(
    popup.getByRole("heading", { name: "余震", exact: true }),
  ).toBeVisible();
  await expect(page.locator("a a, button a")).toHaveCount(0);
});

test("abilities: grid and table share the same responsive preview", async ({
  page,
}) => {
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 });
    let summary: string | undefined;
    for (const view of ["grid", "table"]) {
      await page.goto("/abilities?lang=zh-CN&q=blink&view=" + view);
      const link = page
        .locator('a[href^="/abilities/antimage_blink?"]')
        .first();
      await expect(link).toHaveAttribute("data-interactive-ready", "true");
      await link.focus();
      const popup = page.getByRole("tooltip");
      await expect(popup).toHaveCSS("width", Math.min(500, width - 16) + "px");
      await expect(popup.locator("[data-ability-hover]")).toContainText("闪烁");
      await expect(popup).toContainText("冷却");
      if (summary) expect(await popup.innerText()).toBe(summary);
      summary = await popup.innerText();
      expect(
        await popup.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await page.keyboard.press("Escape");
    }
  }
});

test("heroes and abilities: skill previews keep their width and scroll within the viewport", async ({
  page,
  request,
}) => {
  const index: ReleaseIndex = await (await request.get("/api/releases")).json();
  const release = index.releases.find((r) => r.patch === "7.42a");
  test.skip(!release, "Requires Bex's 7.42a talents.");
  await page.goto("/heroes/bex?lang=zh-CN&release=" + release!.id);
  const popup = page.getByRole("tooltip");
  const title = popup.getByRole("heading", { name: "神嚎之沌", exact: true });
  for (const width of [1530, 390, 320]) {
    await page.setViewportSize({ width, height: 720 });
    for (const scope of ["#talents", "nav", "[data-hero-upgrade]"]) {
      const link = page
        .locator(scope + ' a[href="#skill-bex_howling_mass"]')
        .first();
      await expect(link).toHaveAttribute("data-interactive-ready", "true");
      await link.scrollIntoViewIfNeeded();
      if (width === 1530) await link.hover();
      else await link.focus();
      await expect(title).toBeInViewport();
      await expect(popup).toHaveCSS("width", Math.min(500, width - 16) + "px");
      const rect = (await popup.boundingBox())!;
      expect(rect.x).toBeGreaterThanOrEqual(8);
      expect(rect.x + rect.width).toBeLessThanOrEqual(width - 8);
      expect(rect.y).toBeGreaterThanOrEqual(8);
      expect(rect.y + rect.height).toBeLessThanOrEqual(712);
      expect((await title.boundingBox())!.height).toBeLessThan(30);
      const card = popup.locator("article");
      expect(
        await card.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      if (scope === "#talents") {
        const atBottom = await popup.evaluate(async (el) => {
          el.scrollTop = el.scrollHeight;
          // Scroll schedules repositioning on the next animation frame.
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
          return (
            el.scrollTop > 0 &&
            el.scrollTop + el.clientHeight >= el.scrollHeight - 1
          );
        });
        expect(atBottom).toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(popup).toHaveCount(0);
      await page.mouse.move(1, 1);
    }
  }
});

test("heroes and abilities: inline names use the linked skill's pinned image", async ({
  page,
  request,
}) => {
  const index: ReleaseIndex = await (await request.get("/api/releases")).json();
  const release = index.releases.find((r) => r.patch === "7.42a");
  test.skip(!release, "Requires Bex's 7.42a upgrades.");
  const query = "?lang=zh-CN&release=" + release!.id;
  await page.goto("/heroes/bex" + query);
  const links = page.locator('[data-hero-upgrade] > a[href^="#skill-"]');
  await expect(links).toHaveCount(3);
  for (const link of await links.all()) {
    const hash = (await link.getAttribute("href"))!;
    const icon = link.locator("img");
    await link.scrollIntoViewIfNeeded();
    await expect(icon).toHaveAttribute("alt", "");
    await expect
      .poll(() => icon.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    const src = await icon.getAttribute("src");
    const card = page.locator(hash).locator("[data-ability-header] img");
    await card.scrollIntoViewIfNeeded();
    const target = await card.getAttribute("src");
    expect(src!.split("&width=")[0]).toBe(target!.split("&width=")[0]);
    expect(
      await icon.evaluate((img) => img.getBoundingClientRect().height),
    ).toBeLessThanOrEqual(14);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await links.getByText("寰宇魔物").click();
  await expect(page).toHaveURL(/#skill-bex_cosmic_horrors$/);
  await expect(
    page.locator('#talents a[href="#skill-bex_cosmic_horrors"] img').first(),
  ).toBeVisible();
  await page.goto("/abilities/bex_shriek" + query);
  await expect(
    page
      .locator('.game-description img[src*="/ability/bex_howling_mass?"]')
      .first(),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("heroes and abilities: align skill labels and values in wide and narrow cards", async ({
  page,
}) => {
  test.skip(
    process.env.MEDOTA2_SHARED_WEB !== "1",
    "Uses Alchemist's Acid Spray.",
  );
  await page.goto("/heroes/alchemist?lang=zh-CN");
  const fields = page.locator("#skill-alchemist_acid_spray dl").first();
  for (const width of [1530, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const rows = await fields.locator("dt").evaluateAll((labels) =>
      labels.map((label) => {
        const text = (
          label.querySelector("a") ?? label
        ).getBoundingClientRect();
        const value = label.nextElementSibling!.getBoundingClientRect();
        return { labelTop: text.top, top: value.top, left: value.left };
      }),
    );
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (const row of rows) expect(row.labelTop).toBeCloseTo(row.top, 1);
    expect(rows[2]!.left).toBeCloseTo(rows[0]!.left, 1);
    if (width === 390) expect(rows[1]!.left).toBeCloseTo(rows[0]!.left, 1);
    else expect(rows[1]!.top).toBeCloseTo(rows[0]!.top, 1);
  }
});

test("heroes and abilities: readable tooltips and mobile layout", async ({
  page,
}) => {
  await page.goto("/heroes/antimage");
  await expect(
    page.getByRole("heading", { name: "天赋树", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "英雄属性", exact: true }),
  ).toBeVisible();
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(
    /npc_dota_|DOTA_ABILITY_|special_bonus_|\{s:|%[a-z_]+%|SourceRevision|SHA-256/u,
  );
  await page.goto("/abilities/antimage_blink");
  await expect(
    page.getByRole("heading", { name: "闪烁", level: 1 }),
  ).toBeVisible();
  await expect(page.locator("main")).toContainText("冷却");
  await expect(page.locator("main")).toContainText("魔法消耗");
  expect(await page.locator("main").innerText()).not.toMatch(
    /antimage_blink|DOTA_|blink_range|BaseClass|Provenance/u,
  );
  if (process.env.MEDOTA2_SHARED_WEB !== "1") {
    await expect(page.locator("main")).toContainText("12 / 10 / 8 / 6");
    await expect(page.locator("main")).toContainText("750 / 900 / 1050 / 1200");
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of [
    "/heroes",
    "/heroes/antimage",
    "/abilities",
    "/abilities/antimage_blink",
  ]) {
    await page.goto(route);
    await expect(page.locator("h1")).toBeVisible();
    if (route === "/abilities") {
      const cards = page.locator(
        '.ability-catalog-grid a[href^="/abilities/"]',
      );
      await expect(cards.first()).toBeVisible();
      const clipped = await cards.evaluateAll((links) =>
        links
          .filter((link) => {
            const box = link.getBoundingClientRect();
            const text = link
              .querySelector("h2")
              ?.parentElement?.getBoundingClientRect();
            return (
              !text ||
              box.height !== 62 ||
              text.top < box.top ||
              text.bottom > box.bottom
            );
          })
          .map((link) => link.getAttribute("href")),
      );
      expect(clipped).toEqual([]);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
});

test("viewport: prewarms first-screen images before tab navigation and keeps search interactive", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(90_000);
  const index = (await (
    await request.get("/api/releases")
  ).json()) as ReleaseIndex;
  const fixture = index.releases
    .find((release) => release.id === index.defaultRelease)
    ?.catalogClient?.startsWith("fixture-");
  await page.goto("/heroes");
  await page.waitForFunction(
    () =>
      ["heroes", "abilities", "units", "items"].every((entity) =>
        performance
          .getEntriesByType("mark")
          .some((entry) =>
            entry.name.startsWith(`medota2:viewport:${entity}:`),
          ),
      ),
    undefined,
    { timeout: 60_000 },
  );
  const timings = [];
  for (const [entity, label, search] of [
    ["abilities", "技能", "搜索技能"],
    ["heroes", "英雄", "搜索英雄"],
    ["units", "单位", "搜索单位"],
    ["heroes", "英雄", "搜索英雄"],
    ["items", "物品", "搜索物品"],
    ["heroes", "英雄", "搜索英雄"],
  ]) {
    // The fixed fixture intentionally has no unit/item source or portraits.
    // Verify that boundary instead of waiting for images that cannot exist.
    if (fixture && (entity === "units" || entity === "items")) {
      await page
        .getByRole("navigation", { name: "图鉴分类" })
        .getByRole("link", { name: label, exact: true })
        .click();
      await expect(page.locator("main")).toContainText("尚未接入");
      await expect(page.locator("main img")).toHaveCount(0);
      continue;
    }
    // Observe the first painted destination frame, not a later image-loaded state.
    await page.evaluate(
      ({ entity, label }) => {
        let started = performance.now();
        document.addEventListener(
          "pointerdown",
          () => {
            started = performance.now();
          },
          { once: true, capture: true },
        );
        (window as unknown as { viewportSample: unknown }).viewportSample =
          null;
        const observe = () => {
          // Inspect destination geometry only. Scanning the old, still-growing
          // catalog every frame forces layout and can delay the navigation itself.
          if (
            location.pathname !== `/${entity}` ||
            !document.querySelector("main h1")?.textContent?.includes(label)
          ) {
            requestAnimationFrame(observe);
            return;
          }
          const images = [
            ...document.querySelectorAll<HTMLImageElement>("main img"),
          ].filter((img) => {
            const rect = img.getBoundingClientRect();
            return (
              rect.width > 0 &&
              rect.height > 0 &&
              rect.top < innerHeight &&
              rect.bottom > 28
            );
          });
          if (location.pathname === `/${entity}` && images.length) {
            (window as unknown as { viewportSample: unknown }).viewportSample =
              {
                entity,
                elapsed: performance.now() - started,
                visible: images.length,
                visibleSources: images.map((img) => img.currentSrc || img.src),
                disabledSearch:
                  document.querySelector<HTMLInputElement>(
                    'main input:not([type="hidden"])',
                  )?.disabled ?? true,
                missing: images
                  .filter((img) => !img.complete || !img.naturalWidth)
                  .map((img) => img.currentSrc || img.src),
              };
          } else requestAnimationFrame(observe);
        };
        requestAnimationFrame(observe);
      },
      { entity, label },
    );
    await page
      .getByRole("navigation", { name: "图鉴分类" })
      .getByRole("link", { name: label, exact: true })
      .click();
    await page.waitForFunction(
      () => (window as unknown as { viewportSample: unknown }).viewportSample,
    );
    const sample = await page.evaluate(
      () =>
        (
          window as unknown as {
            viewportSample: {
              missing: string[];
              disabledSearch: boolean;
              visibleSources: string[];
            };
          }
        ).viewportSample,
    );
    timings.push(sample);
    expect(sample.missing).toEqual([]);
    expect(sample.disabledSearch).toBe(false);
    const input = page.getByRole("textbox", { name: search, exact: true });
    await expect(input).toBeEnabled();
    if (entity === "heroes" || entity === "units") {
      await page.waitForTimeout(200);
      const settled = await page.locator("main img").evaluateAll((images) =>
        images
          .filter((img) => {
            const rect = img.getBoundingClientRect();
            return (
              rect.width > 0 &&
              rect.height > 0 &&
              rect.top < innerHeight &&
              rect.bottom > 28
            );
          })
          .map(
            (img) =>
              (img as HTMLImageElement).currentSrc ||
              (img as HTMLImageElement).src,
          ),
      );
      expect(
        settled.filter((src) => !sample.visibleSources.includes(src)),
      ).toEqual([]);
      const card = page.locator(`main a[href^="/${entity}/"]`).first();
      await card.focus();
      await expect(page.getByRole("tooltip").first()).toBeVisible();
      await card.press("Escape");
    }
    await input.fill("test");
    await expect(input).toHaveValue("test");
    await input.fill("");
  }
  await testInfo.attach("viewport-tab-timings", {
    body: JSON.stringify(timings, null, 2),
    contentType: "application/json",
  });
});

test("viewport: the hero grid fills a wide screen without waiting for the search replica", async ({
  page,
  request,
}) => {
  const response = await request.get("/api/catalog/heroes");
  expect(response.ok()).toBe(true);
  const first = await response.json();
  expect(first.items).toHaveLength(Math.min(48, first.total));
  const cursors: string[] = [];
  await page.setViewportSize({ width: 1546, height: 900 });
  await page.route("**/api/catalog/replica", (route) => route.abort());
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/catalog/heroes")
      cursors.push(r.url());
  });
  await page.goto("/heroes?lang=zh-CN");
  const links = page.locator(
    'main a[href^="/heroes/"][data-interactive-ready=true]',
  );
  if (first.total <= 192) {
    await expect(links).toHaveCount(first.total);
    expect(cursors).toEqual([]);
  } else {
    await expect(links.nth(48)).toBeVisible();
    expect(cursors.some((url) => new URL(url).searchParams.has("after"))).toBe(
      true,
    );
  }
  const target = links.nth(Math.min(85, first.total - 1));
  const path = new URL(
    await target.evaluate((link) => (link as HTMLAnchorElement).href),
  ).pathname;
  await target.click();
  await expect(
    page.locator(".hero-overview input[type=range]").first(),
  ).toBeEnabled();
  expect(new URL(page.url()).pathname).toBe(path);
});

test("viewport: an immediate return restores only the matching list when the replica is unavailable", async ({
  page,
}) => {
  await page.route("**/api/catalog/replica", (route) => route.abort());
  await page.goto("/heroes?lang=zh-CN&q=antimage");
  const row = page.locator('main a[href^="/heroes/antimage?"]').first();
  await expect(row).toHaveAttribute("data-interactive-ready", "true");
  const documents: string[] = [];
  page.on("request", (r) => {
    if (r.isNavigationRequest() && r.resourceType() === "document")
      documents.push(r.url());
  });
  await row.click();
  await expect(
    page.locator(".hero-overview input[type=range]").first(),
  ).toBeEnabled();
  await page.goBack();
  await expect(row).toBeVisible();
  const query = page.getByRole("textbox", { name: "搜索英雄", exact: true });
  await expect(query).toHaveValue("antimage");
  await expect(page.locator('main a[href^="/heroes/"]')).toHaveCount(1);
  expect(documents).toEqual([]);
  await row.click();
  await expect(
    page.locator(".hero-overview input[type=range]").first(),
  ).toBeEnabled();
  await page
    .getByRole("navigation", { name: "图鉴分类" })
    .getByRole("link", { name: "英雄", exact: true })
    .click();
  await expect(query).toHaveValue("");
  await expect(page.locator('main a[href^="/heroes/"]').nth(1)).toBeVisible();
});

test("viewport: cached hero return keeps URL, filters, details and history usable without a route request", async ({
  page,
}) => {
  await page.goto("/heroes");
  await expect(page.locator('[data-browser-cache="ready"]')).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "图鉴分类" });
  await tabs.getByRole("link", { name: "技能", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "技能图鉴", exact: true }),
  ).toBeVisible();
  const routeRequests: string[] = [];
  const documents: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "document" && request.isNavigationRequest())
      documents.push(request.url());
    if (new URL(request.url()).pathname === "/heroes" && request.headers().rsc)
      routeRequests.push(request.url());
  });
  await tabs.getByRole("link", { name: "英雄", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "英雄图鉴", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveTitle(/英雄/);
  expect(routeRequests).toEqual([]);
  const search = page.getByRole("textbox", { name: "搜索英雄", exact: true });
  await search.fill("antimage");
  await expect(page.locator('main a[href^="/heroes/"]')).toHaveCount(1);
  await expect(page).toHaveURL(/q=antimage/);
  await page.locator('main a[href^="/heroes/antimage?"]').click();
  await expect(page).toHaveURL(/\/heroes\/antimage\?/);
  const level = page.locator(".hero-overview input[type=range]").first();
  await expect(level).toBeEnabled();
  await level.press("ArrowRight");
  await expect(level).toHaveValue("2");
  await page.goBack();
  await expect(
    page.getByRole("button", { name: "网格视图", exact: true }),
  ).toBeEnabled();
  await expect(search).toHaveValue("antimage");
  await expect(page.locator('main a[href^="/heroes/"]')).toHaveCount(1);
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "技能图鉴", exact: true }),
  ).toBeVisible();
  await page.goForward();
  await expect(search).toHaveValue("antimage");
  await expect(page.locator("main")).toHaveCount(1);
  await page.goForward();
  await expect(page).toHaveURL(/\/heroes\/antimage\?/);
  await expect(level).toBeEnabled();
  await expect(page.locator("main")).toHaveCount(1);
  expect(documents).toEqual([]);
});

test("viewport: cached hero tabs reset filters and preserve language across reload", async ({
  page,
}) => {
  await page.goto("/heroes?q=antimage");
  await expect(page.locator('[data-browser-cache="ready"]')).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "图鉴分类" });
  const search = page.getByRole("textbox", { name: "搜索英雄", exact: true });
  await expect(search).toHaveValue("antimage");
  await tabs.getByRole("link", { name: "单位", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "单位图鉴", exact: true }),
  ).toBeVisible();
  await tabs.getByRole("link", { name: "英雄", exact: true }).click();
  await expect(search).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "网格视图", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await search.fill("antimage");
  await tabs.getByRole("link", { name: "英雄", exact: true }).click();
  await expect(search).toHaveValue("");
  await search.fill("antimage");
  await page.getByRole("combobox", { name: "语言", exact: true }).click();
  await page.getByRole("option", { name: "English", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Hero Catalog", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Search heroes", exact: true }),
  ).toHaveValue("antimage");
  expect(new URL(page.url()).searchParams.get("lang")).toBe("en");
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Search heroes", exact: true }),
  ).toHaveValue("antimage");
  await expect(page.locator('main a[href^="/heroes/"]')).toHaveCount(1);
});

async function reviewedHeroUrl(
  request: import("@playwright/test").APIRequestContext,
  hero: string,
) {
  const index: ReleaseIndex = await (await request.get("/api/releases")).json();
  const release = index.releases.find((r) => r.patch === "7.41f");
  expect(release).toBeDefined();
  return "/heroes/" + hero + "?lang=zh-CN&release=" + release!.id;
}
test("heroes: inventory search, upgrades, consumption and complete reset", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.MEDOTA2_SHARED_WEB !== "1",
    "Uses reviewed 7.41f item and hero data.",
  );
  await page.goto(await reviewedHeroUrl(request, "axe"));
  const health = page.locator('[data-hero-stat="health"]');
  const search = page.getByRole("textbox", { name: "搜索并装备物品" });
  await expect(
    page.getByRole("heading", { name: "物品和状态", exact: true }),
  ).toBeVisible();
  await expect(health).toHaveText("670");
  await expect(search).toHaveCount(0);
  const firstSlot = page.locator(
    '[data-inventory-slot="0"] button[aria-haspopup="dialog"]',
  );
  await firstSlot.click();
  await expect(search).toBeFocused();
  await search.press("Escape");
  await expect(search).toHaveCount(0);
  await expect(firstSlot).toBeFocused();
  await firstSlot.press("Enter");
  const picker = page.locator("[data-inventory-picker-panel]");
  expect((await picker.boundingBox())!.width).toBe(760);
  const columns = await picker
    .locator("[data-equip-item]")
    .evaluateAll(
      (nodes) =>
        new Set(nodes.map((node) => node.getBoundingClientRect().x)).size,
    );
  expect(columns).toBe(4);
  // The wider picker can cover the inventory heading; use an actual outside target.
  await page.getByRole("heading", { name: "斧王", exact: true }).click();
  await expect(search).toHaveCount(0);
  await expect(page.getByText("正在配置第 1 格", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByText("装备和状态即时生效", {
      exact: true,
    }),
  ).toHaveCount(0);
  const slotBoxes = await page
    .locator("[data-inventory-slot]")
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const r = node.getBoundingClientRect();
        return { x: r.x, y: r.y };
      }),
    );
  expect(new Set(slotBoxes.map((box) => box.x)).size).toBe(2);
  expect(new Set(slotBoxes.map((box) => box.y)).size).toBe(3);
  await expect(page.locator("[data-unmodeled-abilities]")).toHaveCount(0);
  await page.getByRole("button", { name: "属性说明", exact: true }).hover();
  await expect(page.getByRole("tooltip")).toContainText(
    "部分条件／被动效果未计入",
  );
  await page.keyboard.press("Escape");
  await firstSlot.click();
  await search.fill("A杖");
  await page
    .locator("[data-item-picker]")
    .getByRole("button", { name: "物品简介：阿哈利姆神杖", exact: true })
    .hover();
  await expect(page.getByRole("tooltip")).toContainText("阿哈利姆神杖");
  await page.keyboard.press("Escape");
  await search.fill("A杖");
  await search.press("Enter");
  await expect(health).toHaveText("1065");
  await expect(search).toHaveCount(0);
  await firstSlot.hover();
  await expect(page.getByRole("tooltip")).toContainText("阿哈利姆神杖");
  await expect(page.locator('[data-source-changes="slot:0"]')).toContainText(
    "+395",
  );
  const healthSegment = page.locator(
    '[data-stat-segments="health"] [data-stat-segment="slot:0"]',
  );
  await expect(healthSegment).toHaveAttribute("data-contribution", "395");
  await expect(healthSegment).toHaveAttribute("data-related", "true");
  await page.keyboard.press("Escape");
  await healthSegment.getByRole("button").hover();
  await expect(
    page.locator('[data-stat-source="slot:0"]').first(),
  ).toHaveAttribute("data-related", "true");
  await expect(page.getByRole("tooltip")).toContainText("395");
  await page.keyboard.press("Escape");
  await firstSlot.focus();
  await expect(firstSlot).toBeFocused();
  await expect(page.locator("[data-inventory-value]")).toHaveText("4,200");
  await expect(page.locator("#skill-axe_counter_helix")).toContainText(
    "冷却 0 秒",
  );
  await page.getByRole("combobox", { name: "神杖配置", exact: true }).click();
  await page.getByRole("option", { name: "已吞服", exact: true }).click();
  await expect(health).toHaveText("670");
  await expect(page.locator("[data-inventory-value]")).toHaveText("0");
  await expect(page.locator("[data-configuration-value]")).toHaveText("5,800");
  await page.getByRole("combobox", { name: "神杖配置", exact: true }).click();
  await page.getByRole("option", { name: "炼金赠予", exact: true }).click();
  await expect(health).toHaveText("1065");
  await expect(page.locator("[data-hero-statuses]")).toContainText(
    "炼金赠予神杖",
  );
  await page.getByRole("button", { name: "魔晶", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "魔晶", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .locator('[data-inventory-slot="1"] button[aria-haspopup="dialog"]')
    .click();
  await search.fill("yinyuezhijing");
  await page
    .getByRole("button", { name: "装备：银月之晶", exact: true })
    .click();
  await expect(page.locator('[data-hero-stat="attackSpeed"]')).toHaveText(
    "268",
  );
  await page.getByRole("button", { name: "银月祝福", exact: true }).click();
  await expect(page.locator('[data-hero-stat="attackSpeed"]')).toHaveText(
    "188",
  );
  await expect(
    page.locator(
      '[data-stat-segments="attackSpeed"] [data-stat-segment="status:moon-consumed"]',
    ),
  ).toHaveAttribute("data-contribution", "60");
  await expect(page.locator("[data-inventory-value]")).toHaveText("0");
  const moonStatus = page.locator('[data-hero-status="moon-consumed"]');
  const moonIcon = moonStatus.getByRole("button", {
    name: "银月祝福",
    exact: true,
  });
  const circle = await moonIcon.boundingBox();
  expect(circle!.width).toBe(32);
  expect(circle!.height).toBe(32);
  const radius = await moonIcon.evaluate((node) =>
    Number.parseFloat(getComputedStyle(node).borderRadius),
  );
  expect(radius).toBeGreaterThanOrEqual(circle!.width / 2);
  await moonIcon.hover();
  await expect(page.getByRole("tooltip")).toContainText("攻击速度 +60");
  await page.keyboard.press("Escape");
  await moonStatus
    .getByRole("button", { name: "移除状态：银月祝福", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(moonStatus).toHaveCount(0);
  await expect(page.locator('[data-hero-stat="attackSpeed"]')).toHaveText(
    "128",
  );
  await page.getByRole("button", { name: "银月祝福", exact: true }).click();
  const summaryRows = await page
    .locator("[data-hero-summary-stats] > div")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().top),
    );
  expect(new Set(summaryRows).size).toBe(1);
  const ordinary = await page
    .locator('[data-inventory-slot="0"]')
    .boundingBox();
  expect(ordinary!.width).toBe(44);
  const controls = await page.locator("[data-upgrade-controls]").boundingBox();
  const lastSlot = await page
    .locator('[data-inventory-slot="1"]')
    .boundingBox();
  expect(controls!.x).toBeGreaterThanOrEqual(lastSlot!.x + lastSlot!.width);
  await page
    .getByRole("slider", { name: "英雄等级", exact: true })
    .press("End");
  await page
    .locator("#skill-axe_counter_helix")
    .getByRole("radio", { name: "4", exact: true })
    .check();
  await page.getByRole("button", { name: "重置全部模拟", exact: true }).click();
  await expect(health).toHaveText("670");
  await expect(
    page.getByRole("slider", { name: "英雄等级", exact: true }),
  ).toHaveValue("1");
  await expect(page.locator('[data-hero-stat="attackSpeed"]')).toHaveText(
    "118",
  );
  await expect(page.locator("[data-configuration-value]")).toHaveText("0");
  await expect(page.locator("[data-hero-statuses]")).toContainText(
    "暂无额外状态",
  );
  await expect(page.locator("#skill-axe_counter_helix")).toContainText(
    "冷却 0.3 秒",
  );
});

test("heroes: neutral item states, tiered enchantments and mobile layout", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.MEDOTA2_SHARED_WEB !== "1",
    "Uses reviewed 7.41f neutral pools.",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(await reviewedHeroUrl(request, "axe"));
  const health = page.locator('[data-hero-stat="health"]');
  const tiers = page.getByRole("group", { name: "中立档位", exact: true });
  await page
    .getByRole("button", { name: "配置：中立物品附魔", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "搜索中立附魔", exact: true })
    .fill("壮实");
  const enchantSearch = page.getByRole("textbox", {
    name: "搜索中立附魔",
    exact: true,
  });
  const brawny = page.getByRole("button", { name: "装备：壮实", exact: true });
  await expect(brawny).toContainText("110");
  await tiers.getByRole("radio", { name: "4 级", exact: true }).check();
  await expect(enchantSearch).toBeVisible();
  await expect(enchantSearch).toHaveValue("壮实");
  await expect(brawny).toContainText("230");
  await tiers
    .getByRole("radio", { name: "4 级", exact: true })
    .press("ArrowLeft");
  await expect(
    tiers.getByRole("radio", { name: "3 级", exact: true }),
  ).toBeChecked();
  await expect(brawny).toContainText("190");
  await tiers.getByRole("radio", { name: "1 级", exact: true }).check();
  await page.getByRole("button", { name: "装备：壮实", exact: true }).click();
  await expect(health).toHaveText("780");
  await page
    .getByRole("button", { name: "配置：中立物品", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "搜索中立物品", exact: true })
    .fill("stonefeather");
  await tiers.getByRole("radio", { name: "2 级", exact: true }).check();
  const neutralSearch = page.getByRole("textbox", {
    name: "搜索中立物品",
    exact: true,
  });
  await expect(neutralSearch).toBeVisible();
  await expect(neutralSearch).toHaveValue("stonefeather");
  await expect(page.getByText("没有匹配的物品", { exact: true })).toBeVisible();
  await tiers.getByRole("radio", { name: "1 级", exact: true }).check();
  await page.locator('[data-equip-item="item_stonefeather_satchel"]').click();
  await expect(page.locator('[data-hero-stat="movementSpeed"]')).toHaveText(
    "327",
  );
  await page
    .getByRole("combobox", { name: "中立物品状态", exact: true })
    .click();
  await page.getByRole("option", { name: "石头", exact: true }).click();
  await expect(page.locator('[data-hero-stat="movementSpeed"]')).toHaveText(
    "315",
  );
  await expect(page.locator('[data-hero-stat="armor"]')).toHaveText("5.88");
  await expect(tiers.getByRole("radio")).toHaveCount(5);
  await tiers.getByRole("radio", { name: "4 级", exact: true }).check();
  await expect(
    tiers.getByRole("radio", { name: "4 级", exact: true }),
  ).toBeChecked();
  await expect(health).toHaveText("670");
  await page
    .getByRole("button", { name: "配置：中立物品附魔", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "搜索中立附魔", exact: true })
    .fill("壮实");
  await page.getByRole("button", { name: "装备：壮实", exact: true }).click();
  await expect(health).toHaveText("900");
  await page
    .getByRole("button", { name: "配置：中立物品", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "搜索中立物品", exact: true })
    .fill("enchanters_bauble");
  await page.locator('[data-equip-item="item_enchanters_bauble"]').click();
  await expect(health).toHaveText("923");
  await page
    .getByRole("spinbutton", { name: "再次打造次数", exact: true })
    .fill("2");
  await expect(health).toHaveText("1084");
  await expect(page.locator("[data-enchantment-state]")).toContainText("×1.8");
  await expect(page.locator("[data-configuration-value]")).toHaveText("0");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "重置全部模拟", exact: true }).click();
  await expect(health).toHaveText("670");
  await expect(page.locator("[data-enchantment-state]")).toHaveCount(0);
});

test("heroes: calculated values link to sources and item actions appear on hover or focus", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.MEDOTA2_SHARED_WEB !== "1",
    "Uses reviewed hero and item data.",
  );
  await page.goto(await reviewedHeroUrl(request, "axe"));
  const healthCalculation = page.locator(
    '[data-calculated-stat="health"] button',
  );
  await healthCalculation.hover();
  await expect(page.locator('[data-calculation-card="health"]')).toContainText(
    "25 × 22",
  );
  await expect(
    page.locator('[data-stat-source="base_health"]'),
  ).toHaveAttribute("data-related", "true");
  await expect(
    page.locator('[data-calculated-stat="strength"]'),
  ).toHaveAttribute("data-related", "true");
  await expect(
    page.locator('[data-calculated-stat="agility"]'),
  ).not.toHaveAttribute("data-related");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-related]")).toHaveCount(0);
  const attackRate = page.locator('[data-stat-source="attack_rate"]');
  await attackRate.getByRole("link").hover();
  const card = page.locator("[data-attribute-calculation]");
  await expect(card).toContainText("实际间隔 = 1.7 秒 × 100 ÷ 有效攻速");
  await expect(card).toContainText("社区公式 · 待实测");
  const row = (await attackRate.boundingBox())!;
  const tooltip = (await page.getByRole("tooltip").boundingBox())!;
  expect(tooltip.x).toBeCloseTo(row.x + row.width, 0);
  expect(tooltip.y).toBeCloseTo(row.y + row.height + 6, 0);
  await expect(card).not.toContainText(
    /AttackInterval|AttacksPerSecond|引擎步长/,
  );
  await page.keyboard.press("Escape");
  const attackTime = page.locator(
    '[data-calculated-stat="baseAttackTime"] button',
  );
  await attackTime.focus();
  const attackCard = page.locator('[data-calculation-card="baseAttackTime"]');
  await expect(attackCard).toHaveText(/= 1.7/);
  const inputs = attackCard.locator("[data-calculation-inputs]");
  await expect(inputs).not.toHaveAttribute("open");
  await expect(attackCard).toContainText("基础攻击间隔 = 1.7", {
    useInnerText: true,
  });
  await expect(attackCard).not.toContainText("0 ÷ 100", { useInnerText: true });
  await inputs.locator("summary").click();
  await expect(attackCard).toContainText("0 ÷ 100", { useInnerText: true });
  await expect(
    page.locator('[data-stat-source="attack_rate"]'),
  ).toHaveAttribute("data-related", "true");
  await expect(
    page.locator('[data-calculated-stat="attackSpeed"]'),
  ).not.toHaveAttribute("data-related");
  await page.keyboard.press("Escape");
  const search = page.getByRole("textbox", {
    name: "搜索并装备物品",
    exact: true,
  });
  await page
    .locator('[data-inventory-slot="0"] button[aria-haspopup="dialog"]')
    .click();
  await search.fill("A杖");
  await search.press("Enter");
  await healthCalculation.hover();
  await expect(page.locator('[data-calculation-card="health"]')).toContainText(
    "35 × 22",
  );
  await expect(page.locator('[data-calculation-card="health"]')).toContainText(
    "= 1065",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "重置全部模拟", exact: true }).focus();
  await page.getByRole("heading", { name: "物品和状态", exact: true }).hover();
  const slot = page.locator('[data-inventory-slot="0"]');
  const remove = slot.getByRole("button", { name: "移除装备 1", exact: true });
  const brief = slot.getByRole("button", {
    name: "物品简介：阿哈利姆神杖",
    exact: true,
  });
  await expect(remove).toHaveCSS("opacity", "0");
  await expect(brief.locator("..")).toHaveCSS("opacity", "0");
  await slot.hover();
  await expect(remove).toHaveCSS("opacity", "1");
  await expect(brief.locator("..")).toHaveCSS("opacity", "1");
  const ordinaryFrame = slot.locator("button[aria-pressed] > span").first();
  await expect(ordinaryFrame).toHaveCSS("border-radius", "0px");
  const bounds = await ordinaryFrame.boundingBox();
  expect(bounds!.width).toBe(bounds!.height);
  await brief.hover();
  await expect(page.getByRole("tooltip")).toContainText("阿哈利姆神杖");
  await page.keyboard.press("Escape");
  await page.getByRole("heading", { name: "物品和状态", exact: true }).hover();
  await remove.focus();
  await expect(remove).toHaveCSS("opacity", "1");
  await remove.press("Enter");
  await expect(page.locator('[data-hero-stat="health"]')).toHaveText("670");
  await expect(
    page
      .locator('[data-neutral-slot="neutral"] button[aria-pressed] > span')
      .first(),
  ).toHaveCSS("border-radius", "50%");
  await expect(
    page
      .locator('[data-neutral-slot="enchantment"] button[aria-pressed] > span')
      .first(),
  ).toHaveCSS("border-radius", "50%");
});

test("heroes: every panel value ranks against the same-level Catalog and shows growth", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.MEDOTA2_SHARED_WEB !== "1",
    "Uses the pinned real hero population.",
  );
  await page.goto(await reviewedHeroUrl(request, "legion_commander"));
  const stats = page.locator("#stats");
  const health = stats.locator('[data-hero-stat="health"] button');
  await expect(health).toHaveAttribute("data-interactive-ready", "true");
  await health.hover();
  const card = page.locator('[data-hero-ranking="health"]');
  await expect(card).toContainText("同版本 · 1级");
  await expect(card.locator('[data-rank-kind="values"]')).toContainText("670");
  await expect(card.locator('[data-rank-kind="growth"]')).toContainText("66");
  await expect(card.locator("[data-rank-result]").first()).toHaveText(
    /第 \d+ \/ \d+ 名 · P\d+$/,
  );
  expect(
    await card.locator('[data-rank-kind="values"] rect').count(),
  ).toBeGreaterThan(100);
  const plot = card.locator('[data-rank-kind="values"] svg');
  const pointTip = card.locator("[data-rank-point-tooltip]");
  await expect(plot.locator("title")).toHaveCount(0);
  await plot.hover({ position: { x: 1, y: 20 } });
  await expect(pointTip).toBeVisible();
  const firstPoint = await pointTip.innerText();
  const nextFrameText = await plot.evaluate((element) => {
    const box = element.getBoundingClientRect();
    element.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        clientX: box.right - 1,
        clientY: box.top + 20,
      }),
    );
    return new Promise<string | null>((resolve) =>
      requestAnimationFrame(() => {
        resolve(
          element.parentElement!.querySelector("[data-rank-point-tooltip]")
            ?.textContent ?? null,
        );
      }),
    );
  });
  expect(nextFrameText).toMatch(/: [\d.]+$/);
  expect(nextFrameText).not.toBe(firstPoint);
  await plot.focus();
  await plot.press("Home");
  await expect(pointTip).toHaveText(firstPoint);
  await plot.press("End");
  await expect(pointTip).toHaveText(nextFrameText!);
  await card.locator("strong").first().hover();
  await expect(pointTip).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("slider", { name: "英雄等级", exact: true }).fill("20");
  await health.focus();
  await expect(card).toContainText("同版本 · 20级");
  await expect(card.locator('[data-rank-kind="values"]')).toContainText("1924");
  await page.keyboard.press("Escape");
  await stats.locator('[data-hero-stat="damageMin"] button').hover();
  const damage = page.locator('[data-hero-ranking="damageMin"]');
  await expect(damage.locator('[data-rank-kind="values"]')).toHaveCount(2);
  await expect(damage).toContainText("下限");
  await expect(damage).toContainText("上限");
  await page.keyboard.press("Escape");
  await stats
    .getByRole("button", { name: "攻击前摇 · 全英雄排名", exact: true })
    .hover();
  await expect(
    page.locator('[data-hero-ranking="raw:attack_animation_point"]'),
  ).toContainText("0.46");
  await page.keyboard.press("Escape");
  await stats
    .getByRole("button", { name: "力量成长 · 全英雄排名", exact: true })
    .hover();
  await expect(
    page.locator(
      '[data-hero-ranking="raw:strength_gain"] [data-rank-kind="growth"]',
    ),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await health.hover();
  const mobilePlot = card.locator('[data-rank-kind="values"] svg');
  await mobilePlot.focus();
  await mobilePlot.press("End");
  const tipBox = await pointTip.boundingBox();
  expect(tipBox!.x).toBeGreaterThanOrEqual(0);
  expect(tipBox!.x + tipBox!.width).toBeLessThanOrEqual(390);
  const box = await card.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("heroes: search provider states, configure levels and remove their contributions", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.MEDOTA2_SHARED_WEB !== "1",
    "Uses pinned modifier localization and providers.",
  );
  await page.goto(await reviewedHeroUrl(request, "axe"));
  const speed = page.locator('[data-hero-stat="attackSpeed"]');
  await expect(speed).toHaveText("118");
  await expect(
    speed.locator("[data-interactive-ready=true]").first(),
  ).toBeAttached();
  await page.getByRole("button", { name: "添加状态", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "添加状态", exact: true });
  const search = panel.getByRole("textbox", { name: "搜索状态或提供方" });
  await search.fill("ogre bloodlust");
  const result = panel.locator(
    '[data-status-result$=":modifier_ogre_magi_bloodlust"]',
  );
  await expect(result).toHaveCount(1);
  await expect(result).toContainText("食人魔魔法师");
  await result.getByRole("button", { name: "4", exact: true }).click();
  await result
    .getByRole("button", { name: "添加状态：嗜血术", exact: true })
    .click();
  await expect(speed).toHaveText("198");
  await search.fill("tower");
  await panel.getByRole("button", { name: "建筑", exact: true }).click();
  await expect(panel.locator("[data-status-result]").first()).toBeVisible();
  await search.press("Escape");
  const state = page.locator(
    '[data-hero-status$=":modifier_ogre_magi_bloodlust"]',
  );
  await state.getByRole("button", { name: "嗜血术", exact: true }).hover();
  await expect(page.getByRole("tooltip").last()).toContainText("食人魔魔法师");
  await state.getByRole("button", { name: "移除状态：嗜血术" }).click();
  await expect(speed).toHaveText("118");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "添加状态", exact: true }).click();
  await search.fill("legion press");
  await panel.getByRole("button", { name: "全部来源", exact: true }).click();
  const press = panel.locator(
    '[data-status-result$=":modifier_legion_commander_press_the_attack"]',
  );
  await press
    .getByRole("button", { name: "添加状态：强攻", exact: true })
    .click();
  await search.press("Escape");
  await expect(
    page.locator(
      '[data-hero-status$=":modifier_legion_commander_press_the_attack"]',
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "重置全部模拟", exact: true }).click();
  await expect(page.locator('[data-hero-status^="external:"]')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("heroes: compare a build and preview an item without losing the active slot", async ({
  page,
  request,
}) => {
  const index: ReleaseIndex = await (await request.get("/api/releases")).json();
  const release = index.releases.find((r) => r.patch === "7.41f");
  test.skip(!release, "Requires the reviewed item catalog");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/heroes/axe?lang=zh-CN&release=" + release!.id);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const hp = page.locator('[data-build-compare="health"]');
  const mp = page.locator('[data-build-compare="mana"]');
  const slot = page.locator(
    '[data-inventory-slot="0"] button[aria-haspopup="dialog"]',
  );
  await slot.click();
  const input = page.getByRole("textbox", { name: "搜索并装备物品" });
  await input.fill("A杖");
  await input.press("Enter");
  await expect(hp).toHaveText(/670 → 1,?065 \(\+395\)/);
  await expect(mp).toHaveText(/291 → 586 \(\+295\)/);
  await expect(hp).toBeInViewport();
  await button("设为基线").click();
  await slot.focus();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "全局搜索" });
  await dialog.getByRole("combobox").fill("跳刀");
  await expect(dialog.getByRole("option", { name: /闪烁匕首/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(slot).toBeFocused();
  await expect(slot).toHaveAccessibleName(/神杖/);
  await page.reload();
  await expect(hp).toHaveText(/1,?065 → 670 \(-395\)/);
  await button("恢复基线").click();
  await expect(hp).toHaveText(/1,?065 → 1,?065 \(0\)/);
  await button("清除基线").click();
  await expect(hp).toHaveText(/670 → 1,?065 \(\+395\)/);
});

test("heroes: 7.42a equipment, consumed Moon Shard and grouped neutral pools", async ({
  page,
  request,
}) => {
  const index: ReleaseIndex = await (await request.get("/api/releases")).json();
  const release = index.releases.find(
    (r) => r.sourceCommit === "4d8a0126ca2dbadbe396dc728c3af38a3c9ef69c",
  );
  test.skip(!release, "Requires the pinned 7028 catalog.");
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/heroes/axe?lang=zh-CN&release=" + release!.id);
  const health = page.locator('[data-hero-stat="health"]');
  const speed = page.locator('[data-hero-stat="attackSpeed"]');
  await expect(health).toHaveText("700");
  await expect(
    health.locator("[data-interactive-ready=true]").first(),
  ).toBeAttached();
  const equip = async (slot: number, id: string) => {
    await page
      .locator(`[data-inventory-slot="${slot}"] button[aria-haspopup="dialog"]`)
      .click();
    await page.getByRole("textbox", { name: "搜索并装备物品" }).fill(id);
    await page.locator(`[data-equip-item="${id}"]`).click();
  };
  await equip(0, "item_bracer");
  await expect(health).toHaveText("850");
  await expect(speed).toHaveText("120"); // 118 base + 2 agility from Bracer.
  await equip(1, "item_moon_shard");
  await expect(speed).toHaveText("260");
  await page.getByRole("button", { name: "银月祝福", exact: true }).click();
  await expect(speed).toHaveText("180");
  await expect(page.locator("[data-inventory-value]")).toHaveText("505");
  const tiers = page
    .getByRole("group", { name: "中立档位", exact: true })
    .getByRole("radio");
  await expect(tiers).toHaveCount(4);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await page
      .getByRole("button", { name: "配置：中立物品", exact: true })
      .click();
    for (let i = 0; i < 4; i++) {
      await tiers.nth(i).check();
      await expect(tiers.nth(i)).toBeChecked();
      await expect(page.locator("[data-equip-item]")).toHaveCount(12);
    }
    await page.locator('[data-equip-item="item_helm_of_the_hivemind"]').click();
    await expect(page.locator('[data-hero-stat="castRangeBonus"]')).toHaveText(
      "120",
    );
    await page.getByRole("button", { name: "重置全部模拟" }).click();
    await expect(health).toHaveText("700");
    await expect(speed).toHaveText("118");
  }
  await page.goto(
    "/items/item_stone_of_recall?lang=zh-CN&release=" + release!.id,
  );
  await expect(page.getByRole("heading", { name: "召回之石" })).toBeVisible();
  await expect(page.getByText("ID 1949", { exact: true })).toBeVisible();
  await page.goto("/items/item_blink?lang=zh-CN&release=" + release!.id);
  await expect(
    page.getByText("快速点击两次会将自己往己方泉水方向传送。"),
  ).toBeVisible();
  await expect(
    page.getByText("传说中这片大陆上来去如风的刺客使用的匕首。"),
  ).toBeVisible();
});

test("heroes: every visible skill lights its shortcut across rows and the title fits its icon", async ({
  page,
  request,
}) => {
  const index: ReleaseIndex = await (await request.get("/api/releases")).json();
  const release = index.releases.find((r) => r.patch === "7.42a");
  test.skip(!release, "Uses Earthshaker's pinned 7.42a data");
  await page.setViewportSize({ width: 1530, height: 680 });
  await page.goto("/heroes/earthshaker?lang=zh-CN&release=" + release!.id);
  const rail = page.locator(".hero-skill-shortcuts");
  const lit = rail.locator("a.is-in-viewport");
  const first = page.locator("#skill-earthshaker_fissure");
  await first.evaluate((el) => el.scrollIntoView());
  await expect(lit).toHaveCount(3);
  await expect(lit.first().locator("span").first()).toHaveCSS(
    "outline-width",
    "2px",
  );
  const headers = page.locator("#abilities [data-ability-title]");
  await expect(headers).toHaveCount(5);
  expect(
    await headers.evaluateAll((nodes) =>
      nodes.every((title) => {
        const rect = title.getBoundingClientRect();
        const icon = title.previousElementSibling!.getBoundingClientRect();
        return (
          title.firstElementChild?.tagName === "H3" &&
          title.lastElementChild?.tagName === "P" &&
          rect.height === icon.height &&
          rect.top === icon.top
        );
      }),
    ),
  ).toBe(true);
  await page
    .locator("#skill-earthshaker_echo_slam")
    .evaluate((el) =>
      window.scrollBy(0, el.getBoundingClientRect().top - innerHeight + 3),
    );
  await expect(lit).toHaveCount(5);
  await page
    .locator("#skill-earthshaker_aftershock")
    .evaluate((el) =>
      window.scrollBy(
        0,
        el.getBoundingClientRect().bottom -
          document.querySelector(".game-tabs")!.getBoundingClientRect().bottom +
          1,
      ),
    );
  await expect(lit).toHaveCount(4);
  await expect(
    rail.locator('a[href="#skill-earthshaker_aftershock"]'),
  ).not.toHaveClass(/is-in-viewport/);
  await page.setViewportSize({ width: 1530, height: 440 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(lit).toHaveCount(0);
});

test("heroes: value effects and reachable bounds use the pinned build and distinguish skill types", async ({
  page,
  request,
}) => {
  const index: ReleaseIndex = await (await request.get("/api/releases")).json();
  const release = index.releases.find((r) => r.patch === "7.42a");
  test.skip(!release, "Uses Fissure's pinned 7.42a data");
  await page.goto("/heroes/earthshaker?lang=zh-CN&release=" + release!.id);
  const skill = page.locator("#skill-earthshaker_fissure");
  await expect(skill.locator("[data-boolean=false]")).toHaveAccessibleName(
    "不无视减益免疫",
  );
  await expect(page.locator("#skill-earthshaker_echo_slam h3")).toHaveCSS(
    "color",
    "rgb(255, 224, 161)",
  );
  await expect(
    page.locator('#skill-earthshaker_aftershock [data-ability-type="passive"]'),
  ).toHaveText("被动技能");
  await expect(skill.locator('[data-ability-type="passive"]')).toHaveCount(0);
  const shock = page.locator("#skill-earthshaker_aftershock");
  await expect(
    shock.locator('[data-damage-type="DAMAGE_TYPE_MAGICAL"] svg.lucide-zap'),
  ).toBeVisible();
  await expect(
    shock.locator('[data-skill-metric="area"] svg.lucide-target'),
  ).toBeVisible();
  await expect(
    shock.locator('[data-skill-metric="damage"] svg.lucide-swords'),
  ).toBeVisible();
  await expect(
    skill.locator(':scope > dl [data-ability-value="AbilityCooldown"]'),
  ).toHaveCount(0);
  await expect(skill.locator('span[data-skill-metric="cooldown"]')).toHaveCount(
    1,
  );
  await expect(
    skill.locator("[data-upgrade-effect=shard] [data-skill-metric=cooldown]"),
  ).toContainText("16");
  for (const ability of [skill, shock]) {
    const sizes = await ability
      .locator(
        ".skill-values dt, .skill-values dd, [data-value-level], [data-skill-metric] a",
      )
      .evaluateAll((nodes) =>
        nodes.map((node) => getComputedStyle(node).fontSize),
      );
    expect(new Set(sizes).size).toBe(1);
  }
  await expect(
    skill.locator('[data-interactive-ready="true"]').first(),
  ).toBeAttached();
  const range = skill.locator('[data-value-field="AbilityCastRange"]').first();
  await range.hover();
  const card = page.locator('[data-value-card="AbilityCastRange"]');
  await expect(card.locator("[data-value-result]")).toHaveText("1600");
  await expect(card.locator("[data-bound=high] summary")).toContainText(
    "英雄等级 15",
  );
  await card.locator("[data-bound=high] summary").click();
  await expect(card.locator("[data-bound=high]")).toContainText("以太透镜");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "+200 沟壑距离", exact: true })
    .press("Enter");
  for (const i of [0, 1]) {
    await page
      .locator(`[data-inventory-slot="${i}"] button[aria-haspopup="dialog"]`)
      .click();
    await page
      .getByRole("textbox", { name: "搜索并装备物品" })
      .fill("aether_lens");
    await page.locator('[data-equip-item="item_aether_lens"]').click();
  }
  await range.locator("..").focus();
  await expect(card.locator("[data-value-result]")).toHaveText("2000 (+400)");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "添加状态", exact: true }).click();
  await page
    .getByRole("textbox", { name: "搜索状态或提供方" })
    .fill("bane enfeeble");
  await page
    .locator(
      '[data-status-result$=":modifier_bane_enfeeble_effect"] button[aria-label^="添加状态"]',
    )
    .click();
  await page.keyboard.press("Escape");
  await range.hover();
  await expect(card.locator("[data-value-result]")).toHaveText("1400 (-200)");
  await expect(card.locator("[data-bound=low]")).toContainText("480");
  await page.keyboard.press("Escape");
  await skill
    .locator('[data-upgrade-effect=shard] [data-value-field="AbilityCooldown"]')
    .first()
    .hover();
  await expect(
    page.locator('[data-value-card="AbilityCooldown"] [data-value-result]'),
  ).toContainText("16 秒");
  await page.keyboard.press("Escape");
  await page.locator('[data-hero-stat="mana"] button').first().hover();
  await expect(
    page.locator('[data-hero-ranking="mana"] [data-value-bounds]'),
  ).toBeVisible();
});
