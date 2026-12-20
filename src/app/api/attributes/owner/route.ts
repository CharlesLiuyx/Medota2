import { catalogJsonResponse } from "@/app/api/catalog/request";
import type { AttributeOwnerKind } from "@/domain/attributes";
import { getWebDatabase } from "@/server/db/client";
import { toPublicEnvironmentIdentity } from "@/server/environment/contract";
import { getAttributeOverview } from "@/server/repositories/attributes";
import {
  ownerAttributeReferences,
  type OwnerAttributes,
} from "@/server/services/attribute-catalog";
import { isListDatasetVersionId } from "@/server/services/catalog-cursor";
import { resolveRelease } from "@/server/services/releases";

export const dynamic = "force-dynamic";
const fields = ["release", "dataset", "kind", "owner"];
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const release = params.get("release");
  const dataset = params.get("dataset");
  const kind = params.get("kind") as AttributeOwnerKind;
  const owner = params.get("owner");
  if (
    fields.some((field) => params.getAll(field).length !== 1) ||
    params.size !== fields.length ||
    !release ||
    !dataset ||
    !isListDatasetVersionId(dataset) ||
    !["hero", "ability", "unit", "item"].includes(kind) ||
    !owner ||
    owner.length > 256
  ) {
    return Response.json(
      { message: "Invalid attribute owner" },
      { status: 400 },
    );
  }
  try {
    const selected = await resolveRelease(release);
    if (!selected?.catalogId)
      return Response.json({ message: "Catalog unavailable" }, { status: 404 });
    if (selected.catalogId !== dataset)
      return Response.json({ message: "Catalog has changed" }, { status: 409 });
    const { meta, snapshot } = await getAttributeOverview(dataset);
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
    const db = await getWebDatabase();
    const identity = toPublicEnvironmentIdentity(await db.verifyIdentity());
    return catalogJsonResponse(
      {
        release,
        dataset: meta.datasetVersionId,
        kind,
        owner,
        references: ownerAttributeReferences(snapshot.entries, kind, owner),
      } satisfies OwnerAttributes,
      identity,
    );
  } catch (error) {
    if (error instanceof Error && "digest" in error) throw error;
    console.error("Attribute owner read failed", error);
    return Response.json(
      { message: "Attribute owner read failed" },
      { status: 500 },
    );
  }
}
