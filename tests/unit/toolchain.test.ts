import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { versions } from "../../scripts/development/versions.mjs";

it("diagnoses missing dependencies before tsx is available without leaking environment values", () => {
  const cwd = mkdtempSync(resolve(tmpdir(), "medota-doctor-"));
  try {
    writeFileSync(resolve(cwd, ".nvmrc"), process.versions.node);
    writeFileSync(
      resolve(cwd, "package.json"),
      JSON.stringify({
        packageManager: "pnpm@11.0.0",
        dependencies: { next: "16.0.0" },
      }),
    );
    const result = spawnSync(
      process.execPath,
      [resolve("scripts/development/doctor.mjs"), "--json"],
      {
        cwd,
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: "",
          Path: "",
          npm_config_user_agent: "pnpm/11.0.0",
          DATABASE_URL: "private-canary",
        },
      },
    );
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).not.toContain("private-canary");
    expect(JSON.parse(result.stdout)).toMatchObject({
      ok: false,
      checks: expect.arrayContaining([
        {
          id: "dependencies",
          ok: false,
          detail: "next",
          action: "pnpm install --frozen-lockfile",
        },
        expect.objectContaining({ id: "docker", ok: false }),
      ]),
    });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

it("checks maintained releases without proposing a database major migration", async () => {
  const pins = {
    node: "26.1.0",
    pnpm: "11.1.0",
    next: "16.0.1",
    postgres: "18.2",
  };
  const catalog = new Map<string, unknown>([
    [
      "nodejs.org",
      [
        { version: "v28.0.0", lts: false },
        { version: "v26.2.0", lts: "LTS" },
      ],
    ],
    [
      "www.postgresql.org",
      [
        { major: "19", latestMinor: "0", supported: true },
        { major: "18", latestMinor: "7", supported: true },
      ],
    ],
  ]);
  const get = async (url: string) =>
    catalog.get(new URL(url).hostname) ?? {
      "latest-11": "11.1.0",
      latest: "16.0.1",
    };
  const updates = await versions(pins, get);
  expect(updates.filter((row) => row.review).map((row) => row.latest)).toEqual([
    "26.2.0",
    "18.7",
  ]);
  await expect(versions({ ...pins, postgres: "12.0" }, get)).rejects.toThrow(
    "PostgreSQL",
  );
});
