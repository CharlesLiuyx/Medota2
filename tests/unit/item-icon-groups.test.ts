import { beforeEach, expect, it, vi } from "vitest";
import { getActiveEntityIcon } from "@/server/repositories/assets";
import { rememberPickerKeys } from "@/server/repositories/item-icon-groups";

const mocks = vi.hoisted(() => ({
  database: vi.fn(),
  preview: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/server/db/client", () => ({ getWebDatabase: mocks.database }));
vi.mock("@/server/db/migrations", () => ({
  assertSchemaCurrent: async () => "ok",
}));
vi.mock("@/config/peer-preview", () => ({ peerPreview: mocks.preview }));

const items = Array.from({ length: 70 }, (_, i) => ({
  internalName: "item_" + i,
}));
const version = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const query = vi.fn();
const read = (i: number, width: number | null = 48, v = version) =>
  getActiveEntityIcon("item", items[i].internalName, width, v);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.database.mockResolvedValue({
    query,
    identity: { environment: "test" },
  });
  query.mockImplementation(async (_sql, [, keys, width, id]) => ({
    rows: (Array.isArray(keys) ? keys : [keys]).map((key) => ({
      item_key: key,
      logical_path: [key, width, id].join("/"),
      content: Buffer.from(key),
    })),
  }));
  rememberPickerKeys(version, items);
});

it("loads the first picker group on demand and isolates database, version and width", async () => {
  expect(query).not.toHaveBeenCalled();
  const icons = await Promise.all([read(1), read(0), read(63)]);
  expect(icons.map((icon) => icon?.logicalPath)).toEqual(
    [1, 0, 63].map((i) => `item_${i}/48/${version}`),
  );
  await read(2);
  expect(query).toHaveBeenCalledTimes(1);
  expect(query.mock.calls[0][1][1]).toHaveLength(64);
  expect((await read(0, 96))?.logicalPath).toBe(`item_0/96/${version}`);
  rememberPickerKeys(other, items);
  expect((await read(0, 48, other))?.logicalPath).toBe(`item_0/48/${other}`);
  mocks.database.mockResolvedValue({
    query,
    identity: { environment: "test" },
  });
  await read(0);
  expect(query).toHaveBeenCalledTimes(4);
});

it("leaves individual, original, unversioned and unrelated icon reads alone", async () => {
  await read(64);
  await read(1, null);
  await read(1, 640);
  await getActiveEntityIcon("item", "item_1", 48);
  await getActiveEntityIcon("ability", "item_1", 48, version);
  expect(query.mock.calls.map(([, params]) => params[1])).toEqual([
    "item_64",
    "item_1",
    "item_1",
    "item_1",
    "item_1",
  ]);
});

it("retries failed batches and never treats absent rows as cached misses", async () => {
  query.mockRejectedValueOnce(new Error("read failed"));
  await expect(read(0)).rejects.toThrow("read failed");
  query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [] });
  mocks.preview.mockResolvedValue(null);
  expect(await read(0)).toBeNull();
  expect(mocks.preview).toHaveBeenCalledOnce();
  expect((await read(0))?.logicalPath).toBe(`item_0/48/${version}`);
});
