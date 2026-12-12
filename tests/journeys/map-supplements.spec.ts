import { expect, test } from "../e2e/test-fixture";
test("map: public layers, estimates and terrain across the release menu", async ({
  page,
  request,
}) => {
  const index = await (await request.get("/api/releases")).json();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const release of index.releases) {
    if (
      !release.mapId ||
      !["7.42a", "7.42", "7.41e", "7.41f"].includes(release.patch)
    )
      continue;
    await page.goto(
      "/map?lang=zh-CN&release=" + encodeURIComponent(release.id),
    );
    const canvas = page.locator("canvas").first();
    await expect(canvas).toHaveAttribute("data-background-ready", "true");
    const regions = page.getByRole("checkbox", { name: "区域边界" });
    // Baseline and production fixtures can predate the optional geometry.
    if (!(await regions.count())) continue;
    for (const name of ["导航栅格", "地面高度", "底图"]) {
      const button = page.getByRole("button", { name: new RegExp(name) });
      await button.first().click();
      await expect(button.first()).toHaveAttribute("aria-pressed", "true");
    }
    for (const name of ["区域边界", "移速路径", "兵线路径", "拉野/叠野秒数"]) {
      const toggle = page.getByRole("checkbox", { name });
      await toggle.check();
      await expect(toggle).toBeChecked();
    }
    if (release.patch.startsWith("7.42")) {
      await expect(page.getByText("收益估算", { exact: true })).toBeVisible();
      await expect(
        page.getByText(/营地组合来自同补丁构建/).first(),
      ).toBeVisible();
      const table = page
        .getByRole("region", { name: "野区与兵线收益" })
        .getByRole("table")
        .first();
      await expect(table.locator("tbody tr")).toHaveCount(28);
    }
    if (release.patch === "7.41e")
      await expect(page.getByText(/营地拉野与叠野时间/)).toContainText("28");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.setViewportSize({ width: 1400, height: 900 });
  }
  expect(errors).toEqual([]);
});
