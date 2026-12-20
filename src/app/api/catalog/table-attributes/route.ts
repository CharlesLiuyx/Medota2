import type { CalculationBasis } from "@/domain/ability-purpose/benchmark";
import { PURPOSE_REVISION } from "@/domain/ability-purpose/taxonomy";
import { isCalculatedColumn } from "@/domain/ability-purpose/ratings";
import type { StrengthLevel } from "@/domain/ability-purpose/strength";
import {
  getPurposeIndex,
  indexDigest,
  PURPOSE_RELEASES,
} from "@/data/ability-purposes";
import {
  abilityComparisonColumns,
  abilityCalculationColumns,
} from "@/presentation/ability-table-columns";
import { addAbilityTableValues } from "@/server/services/ability-table-values";
import { resolveRelease } from "@/server/services/releases";
import { getAttributeOverview } from "@/server/repositories/attributes";
import { buildCatalogAttributeMatrix } from "@/presentation/catalog-table-columns";
import type { AttributeEntry, AttributeOwnerKind } from "@/domain/attributes";
import { canonicalJsonSha256, sha256 } from "@/lib/hash";
import { getWebDatabase } from "@/server/db/client";
import { toPublicEnvironmentIdentity } from "@/server/environment/contract";
import { catalogJsonResponse } from "../request";

export const dynamic = "force-dynamic";
// The weak key has the same lifetime as the validated immutable source snapshot.
const revisions = new WeakMap<readonly AttributeEntry[], string>();
const levelRevisions = new WeakMap<Readonly<Record<string, number>>, string>();
const comparisonRevisions = new WeakMap<
  NonNullable<ReturnType<typeof getPurposeIndex>>,
  string
>();
async function read(request: Request) {
  const params = new URL(request.url).searchParams;
  const release = params.get("release");
  const kind = params.get("kind") as AttributeOwnerKind;
  if (
    !release ||
    params.getAll("release").length !== 1 ||
    params.getAll("kind").length !== 1 ||
    !["hero", "ability", "unit", "item"].includes(kind)
  )
    return Response.json(
      { message: "A pinned release and valid entity kind are required" },
      { status: 400 },
    );
  try {
    const db = await getWebDatabase();
    const identity = toPublicEnvironmentIdentity(await db.verifyIdentity());
    const selected = await resolveRelease(release);
    if (!selected?.catalogId)
      return Response.json({ message: "Catalog unavailable" }, { status: 404 });
    const { meta, snapshot } = await getAttributeOverview(selected.catalogId);
    if (
      !meta ||
      !snapshot ||
      (kind === "unit" && snapshot.missing.includes("单位")) ||
      (kind === "item" && snapshot.missing.includes("物品"))
    )
      return Response.json(
        { message: "Attribute source unavailable" },
        { status: 503 },
      );
    let revision = revisions.get(snapshot.entries);
    if (!revision) {
      revision = sha256(JSON.stringify(snapshot.entries));
      revisions.set(snapshot.entries, revision);
    }
    const purposes = kind === "ability" ? getPurposeIndex(meta) : undefined;
    const profile =
      purposes &&
      PURPOSE_RELEASES.find(
        (entry) => entry.datasetVersionId === meta.datasetVersionId,
      );
    const calculations = profile?.calculations;
    const benchmark = calculations && profile?.benchmark;
    let resourceId = `table-attributes/2:${identity.safeFingerprint}:${meta.datasetVersionId}:${revision}:${kind}`;
    if (purposes) {
      let digest = comparisonRevisions.get(purposes);
      if (!digest) {
        digest = indexDigest(purposes);
        comparisonRevisions.set(purposes, digest);
      }
      resourceId += `:purpose-${PURPOSE_REVISION.presentation}:${digest}`;
      if (calculations) {
        let levels = levelRevisions.get(snapshot.abilityLevels);
        if (!levels) {
          levels = canonicalJsonSha256(snapshot.abilityLevels);
          levelRevisions.set(snapshot.abilityLevels, levels);
        }
        resourceId += `:${calculations}-${PURPOSE_REVISION.calculations}:${benchmark ?? "fixed"}:${levels}`;
      }
    }
    let columns = new Set<string>();
    let calculationLevel: StrengthLevel | undefined;
    let calculationBasis: CalculationBasis | undefined;
    if (request.method === "POST") {
      const text = await request.text();
      if (text.length > 1_000_000)
        return Response.json({ message: "Query too large" }, { status: 400 });
      const body = JSON.parse(text);
      if (!body || typeof body !== "object" || Array.isArray(body))
        return Response.json({ message: "Invalid columns" }, { status: 400 });
      if (body.resourceId !== resourceId)
        return Response.json(
          { message: "Attribute source changed; reload the column manifest" },
          { status: 409 },
        );
      if (
        !Array.isArray(body.columns) ||
        body.columns.length > 2000 ||
        !body.columns.every(
          (key: unknown) => typeof key === "string" && key.length <= 2048,
        )
      )
        return Response.json({ message: "Invalid columns" }, { status: 400 });
      columns = new Set(body.columns);
      if ([...columns].some(isCalculatedColumn)) {
        const level =
          body.calculationLevel === undefined ? "max" : body.calculationLevel;
        if (!["max", 1, 2, 3, 4].includes(level))
          return Response.json(
            { message: "Invalid calculation level" },
            { status: 400 },
          );
        calculationLevel = level;
        const basis =
          body.calculationBasis === undefined
            ? benchmark
              ? "standard"
              : "fixed"
            : body.calculationBasis;
        if (basis !== "fixed" && !(basis === "standard" && benchmark))
          return Response.json(
            { message: "Invalid calculation basis" },
            { status: 400 },
          );
        calculationBasis = basis;
      }
    }
    const matrix = buildCatalogAttributeMatrix(snapshot.entries, kind, columns);
    const options = purposes
      ? [
          ...(calculations ? abilityCalculationColumns : []),
          ...abilityComparisonColumns,
          ...matrix.columns,
        ]
      : matrix.columns;
    if (request.method === "POST") {
      const known = new Set(options.map((column) => column.key));
      if ([...columns].some((key) => !known.has(key)))
        return Response.json(
          { message: "Unknown attribute column" },
          { status: 400 },
        );
      if (purposes)
        addAbilityTableValues(
          snapshot.entries,
          purposes,
          columns,
          matrix.values,
          calculationLevel && calculations
            ? {
                level: calculationLevel,
                levels: snapshot.abilityLevels,
                sourceCommit: meta.sourceCommit,
                benchmark:
                  calculationBasis === "standard" ? benchmark : undefined,
              }
            : undefined,
        );
      return catalogJsonResponse(
        {
          version: 2,
          resourceId,
          loadedColumns: [...columns],
          ...(calculationLevel
            ? { calculationLevel, ...(benchmark ? { calculationBasis } : {}) }
            : {}),
          values: matrix.values,
        },
        identity,
      );
    }
    return catalogJsonResponse(
      {
        version: 2,
        release,
        kind,
        datasetVersionId: meta.datasetVersionId,
        resourceId,
        ...(benchmark ? { benchmark } : {}),
        columns: options,
      },
      identity,
    );
  } catch (error) {
    if (error instanceof Error && "digest" in error) throw error;
    if (error instanceof SyntaxError)
      return Response.json({ message: "Invalid JSON" }, { status: 400 });
    console.error("Catalog table attributes read failed", error);
    return Response.json(
      { message: "Attribute query failed" },
      { status: 500 },
    );
  }
}
export const GET = read;
export const POST = read;
