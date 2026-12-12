export interface CheckTask {
  id: string;
  reason: string;
  command: string;
  args: string[];
  inputs: string[];
  related?: string[];
  kind: "static" | "browser" | "database" | "build" | "benchmark";
}
export interface CheckPlan {
  schemaVersion: 1;
  paths: string[];
  tasks: CheckTask[];
  browser: boolean;
  database: boolean;
  summary: string;
}
export const unitSpec: RegExp;
export function changedFiles(base?: string): string[];
export function createPlan(
  paths: string[],
  options?: { extended?: boolean },
): CheckPlan;
export function publicationPlan(
  plan: CheckPlan,
  fixtureOnly?: boolean,
): CheckPlan;
export function executionPlan(
  plan: CheckPlan,
  options?: { lane?: string; shard?: string; browserTask?: string },
): CheckPlan;
export function parseArguments(args: string[]): {
  retryFailed?: string;
  base?: string;
  lane?: string;
  shard?: string;
  browserTask?: string;
  files?: string[];
  plan: boolean;
  json: boolean;
  force: boolean;
  watch: boolean;
  publication: boolean;
  extended: boolean;
};

export function warmRoutesForScopes(scopes?: string[]): string[];
