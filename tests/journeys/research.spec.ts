import { expect, test } from "../e2e/test-fixture";

test("heroes: compare study branches and reproduce measurements", async ({
  page,
}) => {
  await page.goto("/heroes/antimage");
  await page.getByRole("link", { name: /对局研究/ }).click();
  await expect(page.getByRole("heading", { name: "对局研究" })).toBeVisible();
  await expect(page).toHaveURL(/hero=npc_dota_hero_antimage.*release=/);
  const end = page.getByRole("row", { name: /抵达时的时间余量/ });
  await page.getByLabel("目标时限（秒）").fill("1");
  await expect(end).toContainText("晚了");
  await page.getByLabel("对手发现后会封锁目标").uncheck();
  await expect(page.getByText("对手封锁", { exact: true })).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出研究记录" }).click();
  const stream = await (await download).createReadStream();
  const record = JSON.parse((await stream.toArray()).join(""));
  expect(record.input.deadline).toBe(1);
  record.observations = [
    {
      ...record.template,
      reference: "test",
      perspective: "observer",
      arrivalMs: 1,
    },
  ];
  const upload = () =>
    page.locator('input[type="file"]').setInputFiles({
      name: "case.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(record)),
    });
  await page.getByLabel("目标时限（秒）").fill("20");
  await upload();
  await expect(page.getByLabel("目标时限（秒）")).toHaveValue("1");
  await expect(page.getByText(/首个差异为/)).toBeVisible();
  record.catalog.client_version = "other";
  await upload();
  await expect(page.getByText(/无法复算/)).toBeVisible();
});

test("heroes releases: all versions use the same catalog and hero detail", async ({
  page,
  request,
}) => {
  const index = await (await request.get("/api/releases")).json();
  const head = await (await request.get("/api/catalog/head")).json();
  expect(index.defaultRelease).toBe("c:" + head.datasetVersionId);
  await page.goto("/heroes?lang=zh-CN");
  const menu = page.getByRole("combobox", { name: "全局版本", exact: true });
  await menu.click();
  const options = page
    .getByRole("listbox", { name: "全局版本" })
    .getByRole("option");
  await expect(options).toHaveCount(index.releases.length);
  expect((await options.allTextContents()).join(" ")).not.toContain("预览");
  await page.keyboard.press("Escape");
  for (const r of index.releases.filter((r: { patch: string }) =>
    ["7.42a", "7.42"].includes(r.patch),
  )) {
    await menu.click();
    await options.filter({ hasText: r.label }).click();
    await expect(menu).toContainText(r.label);
    await expect(page.locator('main a[href^="/heroes/bex?"]')).toHaveCount(
      r.patch === "7.42a" ? 1 : 0,
    );
    await expect(
      page.locator('main a[href^="/heroes/antimage?"]').first(),
    ).toBeVisible();
    expect(new URL(page.url()).searchParams.get("release")).toBe(r.id);
    await expect(
      page.getByPlaceholder("搜索英雄名称、拼音或别称…"),
    ).toBeVisible();
  }
  const latest = index.releases.find(
    (r: { catalogClient: string }) => r.catalogClient === "7028",
  );
  if (latest) {
    await page.goto("/attributes?lang=zh-CN&release=" + latest.id);
    await expect(
      page.getByRole("list", { name: "属性结果" }).getByRole("listitem"),
    ).toHaveCount(64);
    await expect(
      page.getByRole("heading", { name: "物品威力", exact: true }),
    ).toBeVisible();
    await page.goto("/heroes/axe?lang=zh-CN&release=" + latest.id);
    await expect(page.locator('[data-hero-stat="health"]')).toHaveText("700");
    await page.locator('[data-calculated-stat="health"] button').hover();
    await expect(
      page.locator('[data-calculation-card="health"]'),
    ).toContainText("25 × 20");
    await page.goto("/heroes/bex?lang=zh-CN&release=" + latest.id);
    await expect(page.getByRole("link", { name: /对局研究/ })).toBeVisible();
  }
  await page.goto(
    "/research/review?tab=hero&hero=npc_dota_hero_antimage&lang=zh-CN",
  );
  await expect(page).toHaveURL(/\/heroes\/antimage\?.*release=/);
  await expect(page.locator("h1").first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText(
    /切换审阅英雄|本机候选审阅/,
  );
});
