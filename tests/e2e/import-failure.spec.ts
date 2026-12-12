import { expect, test } from "./test-fixture";
import {
  deleteImportFailureFixture,
  insertImportFailureFixture,
} from "../helpers/import-failure-fixture";

test("@smoke a failed import preserves the active catalog and its assets", async ({
  page,
  request,
}) => {
  const activeCatalog = async () => {
    const response = await request.get("/api/catalog/head");
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const before = await activeCatalog();
  expect(before).toMatchObject({
    datasetVersionId: expect.any(String),
    assetDatasetVersionId: expect.any(String),
  });
  const failure = await insertImportFailureFixture();
  try {
    await page.goto("/heroes");
    await expect(
      page.locator('a[href^="/heroes/antimage?"]').first(),
    ).toBeVisible();
    await expect(
      page.getByRole("complementary").filter({ hasText: /更新/ }).first(),
    ).toBeVisible();
    expect(await activeCatalog()).toEqual(before);
  } finally {
    await deleteImportFailureFixture(failure);
  }
});
