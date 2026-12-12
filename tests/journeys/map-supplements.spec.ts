import { expect, test } from "../e2e/test-fixture";
for (const patch of ["7.42a", "7.42", "7.41e", "7.41f"]) {
  test(
    "map: layers, estimates and terrain for " + patch,
    async ({ page, request }) => {
      const index = await (await request.get("/api/releases")).json();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const versions = index.releases.filter(
        (r: { patch: string; mapId: string | null }) =>
          r.mapId && r.patch === patch,
      );
      test.skip(!versions.length, "Map unavailable in this fixture");
      for (const release of versions) {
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
        for (const name of [
          "区域边界",
          "移速路径",
          "兵线路径",
          "拉野/叠野秒数",
        ]) {
          const toggle = page.getByRole("checkbox", { name });
          await toggle.check();
          await expect(toggle).toBeChecked();
        }
        if (release.patch.startsWith("7.42")) {
          await expect(
            page.getByText("收益估算", { exact: true }),
          ).toBeVisible();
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
          await expect(page.getByText(/营地拉野与叠野时间/)).toContainText(
            "28",
          );
        const campLayer = page
          .locator("label")
          .filter({ hasText: "野怪营地" })
          .locator("img");
        await expect(campLayer).toHaveAttribute(
          "src",
          /\/map\/icons\/minimap_creepcamp_mid\?v=[0-9a-f]{64}$/,
        );
        const timings = page.locator("details").filter({
          has: page
            .locator("summary")
            .filter({ hasText: "营地拉野与叠野时间" }),
        });
        if (release.patch === "7.41e") await timings.locator("summary").click();
        const target =
          release.patch === "7.41e"
            ? timings.getByRole("button").filter({ hasText: /拉 / })
            : page.locator("table tbody button");
        await target.first().click();
        await page.getByRole("button", { name: "关闭点位详情" }).click();
        await canvas.scrollIntoViewIfNeeded();
        const rect = (await canvas.boundingBox())!;
        const x = rect.x + rect.width / 2,
          y = rect.y + rect.height / 2;
        await page.mouse.move(x, y);
        const card = page
          .getByRole("complementary", { name: "选中对象属性与操作" })
          .getByRole("region", { name: "营地组合详情" });
        await expect(card).toContainText(/叠野.*:\d+/);
        await expect(card).toContainText("生成点 X");
        if (release.patch === "7.41e") {
          await expect(card).toContainText(/拉野：:\d+/);
          await expect(card).toContainText("野怪组合待补全");
          await expect(card).toContainText("金币 待补全");
        } else {
          await expect(card).toContainText(/金币 \d+/);
          await expect(card).toContainText(/经验 \d+/);
          await expect(card).toContainText("×");
        }
        if (release.patch === "7.41f" || release.mapClient === "7029")
          await expect(card).not.toContainText("待补全");
        else {
          await expect(card).toContainText("刷新区域 Z 轴范围待补全");
          await expect(card).toContainText("点击营地");
          await expect(card.getByRole("link")).toHaveCount(0);
          await page.mouse.click(x, y);
          await page.mouse.move(5, 5);
          const link = card.getByRole("link", { name: /charlesliu@one2x.ai/ });
          await expect(link).toBeVisible();
          const url = new URL((await link.getAttribute("href"))!);
          expect(url.protocol).toBe("mailto:");
          expect(url.pathname).toBe("charlesliu@one2x.ai");
          expect(url.searchParams.get("subject")).toContain(release.patch);
          expect(url.searchParams.get("body")).toMatch(
            /neutralcamp_.*\s+X -?\d+.*Y -?\d+.*\s+待补全项目 .*生成点高度/,
          );
        }
        if (release.mapClient === "7029") {
          await page
            .getByRole("textbox", { name: "搜索地图点位" })
            .fill("遗迹");
          await page.getByRole("button", { name: /遗迹 5528, 5000/ }).click();
          await page.mouse.move(5, 5);
          const panel = page.getByRole("complementary", {
            name: "选中对象属性与操作",
          });
          await expect(panel).toContainText("夜魇 · 高度 248");
          await expect(panel).not.toContainText(
            /待补全|阵营未提供|部分资料仍在整理中/,
          );
        }
        await page.setViewportSize({ width: 390, height: 844 });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.setViewportSize({ width: 1400, height: 900 });
      }
      expect(errors).toEqual([]);
    },
  );
}

test("map: switching from 7.41f to 7.42a keeps the same Ancient and map artwork", async ({
  page,
  request,
}, testInfo) => {
  const index = await (await request.get("/api/releases")).json();
  const find = (patch: string) =>
    index.releases.find(
      (r: { patch: string; mapId: string | null }) =>
        r.patch === patch && r.mapId,
    );
  const reference = find("7.41f"),
    next = find("7.42a");
  test.skip(!reference || !next, "Both maps are required to compare artwork.");
  // Only count images drawn into a background that actually reached the visible canvas.
  await page.addInitScript(() => {
    const artwork = new WeakMap<HTMLCanvasElement, Set<string>>();
    const prototype = CanvasRenderingContext2D.prototype;
    prototype.drawImage = new Proxy(prototype.drawImage, {
      apply(draw, ctx: CanvasRenderingContext2D, args) {
        const result = Reflect.apply(draw, ctx, args);
        const image = args[0];
        if (
          image instanceof HTMLImageElement &&
          (image.src.includes("/map/icons/") ||
            image.src.endsWith("/map-wisdom.svg"))
        ) {
          let urls = artwork.get(ctx.canvas);
          if (!urls) artwork.set(ctx.canvas, (urls = new Set()));
          urls.add(image.src);
        } else if (image instanceof HTMLCanvasElement) {
          const urls = artwork.get(image);
          if (urls)
            ctx.canvas.dataset.paintedIcons = JSON.stringify([...urls].sort());
        }
        return result;
      },
    });
  });
  await page.goto(
    "/map?lang=zh-CN&release=" + encodeURIComponent(reference.id),
  );
  const canvas = page.locator("canvas").first();
  const capture = async (patch: string) => {
    await expect(canvas).toHaveAttribute("data-background-ready", "true");
    const legend = page.locator("aside label img");
    await expect(legend).toHaveCount(14);
    const layers = await legend.evaluateAll((images) =>
      images.map((img) => (img as HTMLImageElement).src),
    );
    const ancient = layers.find((url) =>
      url.includes("/map/icons/minimap_ancient?v="),
    );
    expect(ancient).toBeTruthy();
    const painted: string[] = JSON.parse(
      (await canvas.getAttribute("data-painted-icons")) ?? "[]",
    );
    expect(painted).toContain(ancient);
    expect(painted.some((url) => url.endsWith("/map-wisdom.svg"))).toBe(true);
    expect(painted).toHaveLength(21);
    await page.screenshot({
      path: testInfo.outputPath("map-" + patch + ".png"),
    });
    return { layers, painted };
  };
  const baseline = await capture("7.41f");
  await page.getByRole("combobox", { name: "全局版本", exact: true }).click();
  await page.getByRole("option", { name: next.label, exact: true }).click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("release") === next.id,
  );
  await expect(page.getByText(/图标沿用 7\.41f/)).toBeAttached();
  expect(await capture("7.42a")).toEqual(baseline);
});
