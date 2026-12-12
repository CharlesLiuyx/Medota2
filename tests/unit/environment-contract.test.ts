import { describe, expect, it } from "vitest";
import type {
  DataClass,
  DatabaseIdentity,
  DatabaseOperation,
  DatabaseRole,
  EnvironmentDeclaration,
  ResetPolicy,
  RuntimeEnvironment,
} from "@/domain/environment";
import { assertDatabaseIdentitiesConverge } from "@/server/environment/contract";
import {
  attestEnvironment,
  CONTROL_CONSTRAINT_SHAPE,
  CONTROL_TABLE_SHAPE,
  EnvironmentContractError,
  parseDatabaseEndpoint,
  PGCRYPTO_EXTENSION_MEMBER_SIGNATURES,
  type DatabaseProbeSnapshot,
} from "@/server/environment/policy";

describe("Environment Contract endpoint policy", () => {
  it("retains only safe connection failure categories, never driver secrets", () => {
    for (const [cause, category] of [
      [new Error("timeout exceeded when trying to connect"), "timeout"],
      [
        { code: "ECONNREFUSED", message: "postgresql://user:secret@host/db" },
        "unreachable",
      ],
      [{ code: "53300", message: "private role exhausted" }, "capacity"],
      [new Error("postgresql://user:secret@host/db"), "unknown"],
    ] as const) {
      const error = new EnvironmentContractError("ENV_CONNECT_FAILED", cause);
      expect(error.connectionFailure).toBe(category);
      expect(error.cause).toBeUndefined();
      expect(JSON.stringify(error)).not.toMatch(
        /secret|postgresql|private role/,
      );
    }
  });
  it("accepts only loopback PostgreSQL targets outside production", () => {
    expect(
      parseDatabaseEndpoint(
        "postgresql://medota2_web:secret@127.0.0.1:54321/medota2_test",
        "test",
      ),
    ).toEqual({
      hostname: "127.0.0.1",
      port: 54321,
      databaseName: "medota2_test",
      username: "medota2_web",
    });
    expectContractError(
      () =>
        parseDatabaseEndpoint(
          "postgresql://medota2_web:secret@database.example/medota2_test",
          "test",
        ),
      "ENV_URL_POLICY_VIOLATION",
    );
  });

  it("does not trust a test-looking password, query, or database suffix", () => {
    expectContractError(
      () =>
        parseDatabaseEndpoint(
          "postgresql://medota2_web:not_test@127.0.0.1/medota2?target=_test",
          "test",
        ),
      "ENV_URL_POLICY_VIOLATION",
    );
    expectContractError(
      () =>
        attestEnvironment(
          scenario({
            declaration: declaration("test"),
            endpointDatabaseName: "medota2_test",
            markerEnvironment: "development",
            markerDataClass: "sandbox",
          }),
        ),
      "ENV_TARGET_MISMATCH",
    );
  });

  it("requires verify-full TLS for a production URL", () => {
    expectContractError(
      () =>
        parseDatabaseEndpoint(
          "postgresql://medota2_web:secret@db.example/medota2",
          "production",
        ),
      "ENV_URL_POLICY_VIOLATION",
    );
    expect(
      parseDatabaseEndpoint(
        "postgresql://medota2_web:secret@db.example/medota2?sslmode=verify-full",
        "production",
      ).databaseName,
    ).toBe("medota2");
  });

  it("rejects ambiguous production URLs even when verify-full is present", () => {
    const endpoint = "postgresql://medota2_web:secret@db.example/medota2";
    const invalid = {
      duplicate: "?sslmode=verify-full&sslmode=disable",
      fragment: "?sslmode=verify-full#ignored",
      encoding: "%ZZ?sslmode=verify-full",
    };
    for (const [reason, suffix] of Object.entries(invalid))
      expectContractError(
        () => parseDatabaseEndpoint(endpoint + suffix, "production"),
        "ENV_URL_POLICY_VIOLATION",
        reason,
      );
  });
});

describe("Environment Contract database attestation", () => {
  it("returns only a safe verified identity for a converged target", () => {
    const identity = attestEnvironment(scenario());
    expect(identity).toMatchObject({
      environment: "development",
      dataClass: "sandbox",
      databaseName: "medota2",
      databaseRole: "web",
      safeFingerprint: "11111111-22222222",
    });
    expect(JSON.stringify(identity)).not.toContain("secret");
    expect(JSON.stringify(identity)).not.toContain("postgresql://");
  });

  it("binds the current and declared roles to the verified identity", () => {
    rejectEachChange("ENV_ROLE_MISMATCH", {
      endpointUsername: "medota2_worker",
      currentUser: "medota2_owner",
      sessionUser: "medota2_owner",
      markerRoleName: "medota2_owner",
    });
    const input = scenario();
    input.probe.marker.workerRole = "unexpected_worker";
    expectContractError(
      () => attestEnvironment(input),
      "ENV_ROLE_MISMATCH",
      "workerRole",
    );
  });

  it("binds the requested target to the marker, database and server identity", () => {
    rejectEachChange("ENV_TARGET_MISMATCH", {
      markerEnvironment: "test",
      markerDataClass: "production-snapshot",
      endpointDatabaseName: "medota2_test",
      markerDatabaseName: "medota2_local",
      expectedInstanceId: "9".repeat(36),
      expectedDatabaseId: "8".repeat(36),
      expectedPostgresSystemIdentifier: "9999999999999999999",
      serverAddress: null,
      serverPort: null,
    });
  });

  it("requires a read-only attestation in a trusted session", () => {
    rejectEachChange("ENV_MARKER_INVALID", {
      transactionReadOnly: false,
      searchPath: "pg_temp, public",
      rowSecurity: "off",
      sessionReplicationRole: "replica",
    });
  });

  it("rejects privilege drift in the active role or any peer", () => {
    rejectEachChange("ENV_ROLE_PRIVILEGE_DRIFT", {
      roleSuperuser: true,
      roleCreateDatabase: true,
      roleCreateRole: true,
      roleInherit: true,
      roleLogin: false,
      roleReplication: true,
      roleBypassRls: true,
      roleMembershipCount: 1,
      expectedRoleMatrix: [
        "medota2_owner:false:false:false:false:true:false:false:1",
        "medota2_web:false:false:false:false:true:false:false:0",
        "medota2_worker:false:false:false:false:true:false:false:1",
      ],
      roleHasControlWrite: true,
      roleHasApplicationDdl: true,
      roleHasApplicationGrantOptions: true,
      parameterPrivileges: ["session_replication_role:SET"],
    });
  });

  it("rejects cross-database reachability and database grant options", () => {
    rejectEachChange("ENV_MARKER_INVALID", {
      accessibleOtherDatabases: ["medota2_test:CONNECT"],
      databaseAccessPrivileges: [
        "medota2_owner:CONNECT:true",
        "medota2_owner:CREATE:false",
        "medota2_owner:TEMPORARY:false",
        "medota2_web:CONNECT:false",
        "medota2_worker:CONNECT:false",
      ].sort(),
    });
  });

  it("allows only the reviewed pgcrypto extension identity and members", () => {
    const pgcrypto = {
      applicationExtensions: ["pgcrypto|1.4|public|medota2_owner"],
      applicationExtensionMembers: PGCRYPTO_EXTENSION_MEMBER_SIGNATURES,
    };
    attestEnvironment(scenario(pgcrypto));
    rejectEachChange(
      "ENV_ROLE_PRIVILEGE_DRIFT",
      {
        applicationExtensions: ["pgcrypto|1.5|public|medota2_owner"],
        applicationExtensionMembers: [
          ...PGCRYPTO_EXTENSION_MEMBER_SIGNATURES,
          "pg_class|table public.disguised_asset",
        ].sort(),
      },
      pgcrypto,
    );
  });

  it("rejects default privileges that grant future writes", () => {
    expectContractError(
      () =>
        attestEnvironment(
          scenario({
            applicationDefaultPrivileges: [
              "medota2_owner|<global>|T|medota2_owner:USAGE:false",
              "medota2_owner|<global>|f|medota2_owner:EXECUTE:false",
              "medota2_owner|public|r|medota2_web:UPDATE:false",
            ].sort(),
          }),
        ),
      "ENV_ROLE_PRIVILEGE_DRIFT",
    );
  });

  it("rejects external data links and prepared transactions", () => {
    rejectEachChange("ENV_ROLE_PRIVILEGE_DRIFT", {
      externalDataLinkCount: 1,
      preparedTransactionCount: 1,
    });
  });

  it("keeps Web read-only and limits Worker writes to the import allowlist", () => {
    const applicationTableDmlPrivileges = ["public.import_runs:INSERT"];
    rejectEachChange("ENV_ROLE_PRIVILEGE_DRIFT", {
      applicationTableDmlPrivileges,
      defaultTransactionReadOnly: "off",
    });
    const worker = {
      role: "worker",
      operation: "import",
    } as const;
    attestEnvironment(scenario({ ...worker, applicationTableDmlPrivileges }));
    rejectEachChange(
      "ENV_ROLE_PRIVILEGE_DRIFT",
      {
        applicationTableDmlPrivileges: ["public.dataset_heads:UPDATE"],
        applicationColumnDmlPrivileges: ["public.import_runs.stage:UPDATE"],
        applicationSequenceWritePrivileges: ["rogue.counter:USAGE"],
        applicationSecurityDefinerFunctions: ["rogue.mutate()"],
      },
      worker,
    );
  });

  it("rejects schema changes that introduce unreviewed write paths", () => {
    rejectEachChange("ENV_ROLE_PRIVILEGE_DRIFT", {
      applicationSecurityDefinerInventory: [
        'public.promote_asset_dataset_version(uuid)|medota2_owner|f|{"search_path=pg_catalog, public"}|' +
          "0".repeat(64),
      ],
      applicationAutomationObjects: ["trigger:public.import_runs:rogue"],
      applicationInvokerRoutines: ["public.rogue()|c|f"],
      applicationReferentialWritePaths: [
        "delete-cascade:hero_import_staging->dataset_heads:rogue_fk",
      ],
    });
  });

  it("requires reset policy convergence across all three roles", () => {
    const base = attestEnvironment(scenario());
    const identities: DatabaseIdentity[] = [
      { ...base, databaseRole: "web" },
      { ...base, databaseRole: "worker" },
      { ...base, databaseRole: "migration", resetPolicy: "run-scoped" },
    ];
    expectContractError(
      () => assertDatabaseIdentitiesConverge(identities),
      "ENV_TARGET_MISMATCH",
    );
  });

  it("rejects writes on a recovery target", () => {
    expectContractError(
      () =>
        attestEnvironment(
          scenario({
            role: "worker",
            operation: "import",
            inRecovery: true,
          }),
        ),
      "ENV_OPERATION_NOT_ALLOWED",
    );
  });
});

describe("Environment Contract destructive-operation policy", () => {
  it("reserves Test Worker access for the fixture adapter", () => {
    const testWorker = {
      declaration: declaration("test", "run-42"),
      role: "worker" as const,
      resetPolicy: "run-scoped" as const,
      endpointDatabaseName: "medota2_test",
      markerDatabaseName: "medota2_test",
      applicationTableDmlPrivileges: ["public.import_runs:INSERT"],
    };
    expectContractError(
      () => attestEnvironment(scenario({ ...testWorker, operation: "import" })),
      "ENV_OPERATION_NOT_ALLOWED",
    );
    expect(() =>
      attestEnvironment(scenario({ ...testWorker, operation: "fixture" })),
    ).not.toThrow();
  });

  it("requires a run identity for synthetic test seeding", () => {
    const seed = (runId: string | null) =>
      attestEnvironment(
        scenario({
          declaration: declaration("test", runId),
          role: "migration",
          operation: "seed",
          resetPolicy: "run-scoped",
          endpointDatabaseName: "medota2_test",
          markerDatabaseName: "medota2_test",
        }),
      );
    seed("run-42");
    expectContractError(
      () => seed(null),
      "ENV_DESTRUCTIVE_CONFIRMATION_REQUIRED",
    );
  });

  it("requires the exact development database name for initial seeding", () => {
    const input = scenario({
      role: "migration",
      operation: "seed",
      resetPolicy: "manual",
    });
    expectContractError(
      () => attestEnvironment(input),
      "ENV_DESTRUCTIVE_CONFIRMATION_REQUIRED",
    );
    expect(() =>
      attestEnvironment({ ...input, confirmation: "medota2" }),
    ).not.toThrow();
  });

  it("requires the exact local-review database name for reset", () => {
    const localReset = scenario({
      declaration: declaration("local-review"),
      role: "migration",
      operation: "reset",
      resetPolicy: "explicit-rebuild",
      endpointDatabaseName: "medota2_local",
      markerDatabaseName: "medota2_local",
    });
    expectContractError(
      () => attestEnvironment(localReset),
      "ENV_DESTRUCTIVE_CONFIRMATION_REQUIRED",
    );
    expect(() =>
      attestEnvironment({ ...localReset, confirmation: "medota2_local" }),
    ).not.toThrow();
    expectContractError(
      () =>
        attestEnvironment({
          ...localReset,
          confirmation: "medota2_local",
          probe: {
            ...localReset.probe,
            marker: { ...localReset.probe.marker, resetPolicy: "manual" },
          },
        }),
      "ENV_DESTRUCTIVE_CONFIRMATION_REQUIRED",
    );
  });

  it("allows production reads and denies promotion even with confirmation", () => {
    const production = {
      declaration: declaration("production"),
      expectedInstanceId: INSTANCE_ID,
      expectedDatabaseId: DATABASE_ID,
      expectedPostgresSystemIdentifier: POSTGRES_SYSTEM_IDENTIFIER,
      resetPolicy: "never",
    } as const;
    attestEnvironment(scenario(production));
    const write = scenario({
      ...production,
      role: "worker",
      operation: "promote",
    });
    for (const confirmation of [null, DATABASE_ID]) {
      expectContractError(
        () => attestEnvironment({ ...write, confirmation }),
        "ENV_OPERATION_NOT_ALLOWED",
        confirmation ? "confirmed" : "unconfirmed",
      );
    }
  });

  it.each([
    ["web", "import"],
    ["worker", "reset"],
    ["migration", "promote"],
  ] as const)("rejects %s role attempting %s", (role, operation) => {
    expectContractError(
      () => attestEnvironment(scenario({ role, operation })),
      "ENV_OPERATION_NOT_ALLOWED",
    );
  });
});

const INSTANCE_ID = "11111111-1111-4111-8111-111111111111";
const DATABASE_ID = "22222222-2222-4222-8222-222222222222";
const POSTGRES_SYSTEM_IDENTIFIER = "7679822317268934693";

function declaration(
  environment: RuntimeEnvironment,
  runId: string | null = null,
): EnvironmentDeclaration {
  const dataClasses: Record<RuntimeEnvironment, DataClass> = {
    development: "sandbox",
    test: "synthetic-fixture",
    "local-review": "production-snapshot",
    production: "live-production",
  };
  return {
    contractVersion: 1,
    environment,
    dataClass: dataClasses[environment],
    runId,
    expectedInstanceId: null,
    expectedDatabaseId: null,
    expectedPostgresSystemIdentifier: null,
  };
}

const expectedRoleNames = {
  migration: "medota2_owner",
  worker: "medota2_worker",
  web: "medota2_web",
};

type Scenario = Partial<
  Omit<DatabaseProbeSnapshot, "marker" | "databaseName">
> & {
  declaration?: EnvironmentDeclaration;
  role?: DatabaseRole;
  operation?: DatabaseOperation;
  resetPolicy?: ResetPolicy;
  endpointUsername?: string;
  endpointDatabaseName?: string;
  markerRoleName?: string;
  markerEnvironment?: RuntimeEnvironment;
  markerDataClass?: DataClass;
  markerDatabaseName?: string;
} & Partial<
    Pick<
      EnvironmentDeclaration,
      | "expectedInstanceId"
      | "expectedDatabaseId"
      | "expectedPostgresSystemIdentifier"
    >
  >;

function scenario({
  declaration: base = declaration("development"),
  role = "web",
  operation = "read",
  resetPolicy = "manual",
  endpointUsername = expectedRoleNames[role],
  endpointDatabaseName = "medota2",
  markerRoleName = expectedRoleNames[role],
  markerEnvironment = base.environment,
  markerDataClass = base.dataClass,
  markerDatabaseName = "medota2",
  expectedInstanceId = base.expectedInstanceId,
  expectedDatabaseId = base.expectedDatabaseId,
  expectedPostgresSystemIdentifier = base.expectedPostgresSystemIdentifier,
  ...probe
}: Scenario = {}): Parameters<typeof attestEnvironment>[0] {
  return {
    declaration: {
      ...base,
      expectedInstanceId,
      expectedDatabaseId,
      expectedPostgresSystemIdentifier,
    },
    role,
    operation,
    expectedRoleNames,
    expectedControlOwnerName: "medota2_control_owner",
    confirmation: null,
    endpoint: {
      hostname: "127.0.0.1",
      port: 54321,
      databaseName: endpointDatabaseName,
      username: endpointUsername,
    },
    probe: {
      databaseName: markerDatabaseName,
      currentUser: expectedRoleNames[role],
      sessionUser: expectedRoleNames[role],
      serverAddress: "172.18.0.2",
      serverPort: 5432,
      inRecovery: false,
      transactionReadOnly: true,
      roleSuperuser: false,
      roleCreateDatabase: false,
      roleCreateRole: false,
      roleInherit: false,
      roleLogin: true,
      roleReplication: false,
      roleBypassRls: false,
      roleMembershipCount: 0,
      expectedRoleMatrix: Object.values(expectedRoleNames)
        .map(
          (roleName) =>
            roleName + ":false:false:false:false:true:false:false:0",
        )
        .sort(),
      roleHasControlWrite: false,
      databaseOwner: expectedRoleNames.migration,
      databaseAccessPrivileges: [
        expectedRoleNames.migration + ":CONNECT:false",
        expectedRoleNames.migration + ":CREATE:false",
        expectedRoleNames.migration + ":TEMPORARY:false",
        expectedRoleNames.web + ":CONNECT:false",
        expectedRoleNames.worker + ":CONNECT:false",
      ].sort(),
      accessibleOtherDatabases: [],
      controlSchemaOwner: "medota2_control_owner",
      controlRelationOwner: "medota2_control_owner",
      controlRelationKind: "r",
      controlTableShape: CONTROL_TABLE_SHAPE,
      controlConstraintShape: CONTROL_CONSTRAINT_SHAPE,
      controlOwnerIsIsolated: true,
      roleHasApplicationDdl: false,
      roleHasApplicationGrantOptions: false,
      applicationDefaultPrivileges: [
        expectedRoleNames.migration +
          "|<global>|T|" +
          expectedRoleNames.migration +
          ":USAGE:false",
        expectedRoleNames.migration +
          "|<global>|f|" +
          expectedRoleNames.migration +
          ":EXECUTE:false",
      ].sort(),
      applicationExtensions: [],
      applicationExtensionMembers: [],
      externalDataLinkCount: 0,
      preparedTransactionCount: 0,
      unexpectedApplicationObjectOwners: [],
      applicationTableDmlPrivileges: [],
      applicationColumnDmlPrivileges: [],
      applicationSequenceWritePrivileges: [],
      applicationSecurityDefinerFunctions: [],
      applicationSecurityDefinerInventory: [],
      applicationInvokerRoutines: [],
      applicationAutomationObjects: [],
      applicationReferentialWritePaths: [],
      parameterPrivileges: [],
      dangerousBuiltinFunctions: [],
      largeObjectPrivileges: [],
      roleOwnsLargeObjects: false,
      postgresSystemIdentifier: POSTGRES_SYSTEM_IDENTIFIER,
      searchPath: "pg_catalog, public, pg_temp",
      rowSecurity: "on",
      sessionReplicationRole: "origin",
      defaultTransactionReadOnly: role === "web" ? "on" : "off",
      ...probe,
      marker: {
        contractVersion: 1,
        instanceId: INSTANCE_ID,
        databaseId: DATABASE_ID,
        environment: markerEnvironment,
        dataClass: markerDataClass,
        databaseName: markerDatabaseName,
        state: "active",
        resetPolicy,
        migrationRole: role === "migration" ? markerRoleName : "medota2_owner",
        workerRole: role === "worker" ? markerRoleName : "medota2_worker",
        webRole: role === "web" ? markerRoleName : "medota2_web",
      },
    },
  };
}

// Isolate one change at a time so an earlier rejection cannot mask a later check.
function rejectEachChange(
  code: EnvironmentContractError["code"],
  changes: Scenario,
  base: Scenario = {},
) {
  for (const [field, value] of Object.entries(changes)) {
    expectContractError(
      () => attestEnvironment(scenario({ ...base, [field]: value })),
      code,
      field,
    );
  }
}

function expectContractError(
  action: () => unknown,
  code: EnvironmentContractError["code"],
  context?: string,
) {
  let error: unknown;
  try {
    action();
  } catch (cause) {
    error = cause;
  }
  expect.soft(error, context).toBeInstanceOf(EnvironmentContractError);
  if (error instanceof EnvironmentContractError) {
    expect.soft(error.code, context).toBe(code);
    expect.soft(error.message, context).not.toMatch(/postgresql:\/\/|secret/);
    expect.soft(error.cause, context).toBeUndefined();
  }
}
