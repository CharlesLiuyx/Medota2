import { expect, it } from "vitest";
import type { LocalDatabaseCredentials } from "@/config/database-credentials";
import {
  DATABASE_ROLE_NAMES_BY_ENVIRONMENT,
  DATABASE_ROLES,
} from "@/domain/environment";
import {
  assertLocalStackCredentialManifest,
  LocalStackIsolationError,
} from "@/server/environment/isolate-local-stack";
import { LOCAL_STACK_DATABASES } from "@/server/environment/adopt-local-stack";

const CONTROL_URL =
  "postgresql://medota2_owner:control-password-that-is-long-and-private@127.0.0.1:54321/medota2";
const LEGACY_CONTROL_URL =
  "postgresql://medota2_owner:medota2_owner@127.0.0.1:54321/medota2";

it("requires a unique local credential for every environment and role before provisioning", () => {
  const manifest = credentials();
  const { development, test } = manifest.databases;
  const validate = (web: string) =>
    assertLocalStackCredentialManifest(
      {
        ...manifest,
        databases: { ...manifest.databases, test: { ...test, web } },
      },
      CONTROL_URL,
      LEGACY_CONTROL_URL,
    );

  validate(test.web);
  const reused = new URL(test.web);
  reused.password = new URL(development.web).password;
  const invalid = {
    crossEnvironment: development.web,
    controlRole: roleUrl("medota2_test", "medota2_owner", "runtime"),
    queryOverride: test.web + "?sslmode=disable",
    reusedPassword: reused.toString(),
  };
  for (const [reason, url] of Object.entries(invalid))
    expect.soft(() => validate(url), reason).toThrow(LocalStackIsolationError);
});

function credentials(): LocalDatabaseCredentials {
  return {
    contractVersion: 1,
    databases: Object.fromEntries(
      LOCAL_STACK_DATABASES.map((spec) => [
        spec.environment,
        Object.fromEntries(
          DATABASE_ROLES.map((role) => [
            role,
            roleUrl(
              spec.databaseName,
              DATABASE_ROLE_NAMES_BY_ENVIRONMENT[spec.environment][role],
              spec.environment + "-" + role,
            ),
          ]),
        ),
      ]),
    ) as LocalDatabaseCredentials["databases"],
  };
}

function roleUrl(databaseName: string, role: string, seed: string): string {
  return (
    "postgresql://" +
    role +
    ":" +
    seed.padEnd(40, "x") +
    "@127.0.0.1:54321/" +
    databaseName
  );
}
