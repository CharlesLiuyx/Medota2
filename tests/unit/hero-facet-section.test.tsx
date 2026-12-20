// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { HeroFacetSection } from "@/components/hero-facet-section";

afterEach(cleanup);

function section(...deprecated: boolean[]) {
  return render(
    <HeroFacetSection
      locale="zh-CN"
      facets={deprecated.map((value) => ({ deprecated: value }))}
      renderFacet={(_, index) => <article key={index}>{index + 1}</article>}
    />,
  );
}

it("uses the heading as the closed disclosure when every facet is removed", () => {
  const view = section(true, true);
  const title = view.getByRole("heading", { name: "命石" });
  expect(title.closest("summary")?.textContent).toContain("已移除 2 项");
  expect(title.closest("details")?.open).toBe(false);
});

it("keeps active facets outside the disclosure and preserves original numbers", () => {
  const view = section(true, false, true);
  expect(view.getByText("2").closest("details")).toBeNull();
  const details = view.container.querySelector("details");
  expect(details?.open).toBe(false);
  expect(view.getByText("1").closest("details")).toBe(details);
  expect(view.getByText("3").closest("details")).toBe(details);
});

it("omits the disclosure for an active list or an empty list", () => {
  const active = section(false);
  expect(active.container.querySelector("details")).toBeNull();
  const empty = section();
  expect(empty.container.querySelector("details")).toBeNull();
  expect(empty.container.textContent).toContain("暂无命石说明");
});
