import "server-only";
import { getWebDatabase } from "@/server/db/client";
import { assertSchemaCurrent } from "@/server/db/migrations";
import type { VerifiedDatabase } from "@/server/environment/contract";

// Both repositories read the same migrations. Share their in-flight check
// only for the same verified database. Each query still checks out normally.
type SchemaChecks = WeakMap<VerifiedDatabase<"read">, Promise<string>>;
const runtime = globalThis as typeof globalThis & {
  medota2CatalogSchemas?: SchemaChecks;
};
const schemas: SchemaChecks =
  process.env.NODE_ENV === "production"
    ? (runtime.medota2CatalogSchemas ??= new WeakMap())
    : new WeakMap();
export async function getCatalogDatabase() {
  const database = await getWebDatabase();
  let schema = schemas.get(database);
  if (!schema) {
    schema = assertSchemaCurrent(database);
    schemas.set(database, schema);
    void schema.catch(() => schemas.delete(database));
  }
  await schema;
  return database;
}
