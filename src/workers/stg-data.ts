import { getStgDataSource, stgEnvironment } from "@/development/stg";

const tasks = {
  import: () => import("./import-catalog"),
  refresh: () => import("./refresh-catalog"),
  units: () => import("./import-unit-assets"),
  items: () => import("./import-item-assets"),
  assets: () => import("./import-assets"),
  diff: () => import("./diff-catalog"),
  purposes: () => import("./review-ability-purposes"),
  audit: () => import("./audit-assets"),
};
const task = process.argv[2] as keyof typeof tasks;
if (!Object.hasOwn(tasks, task)) throw new Error("Unknown stg task.");
Object.assign(process.env, stgEnvironment(getStgDataSource()), {
  MEDOTA2_PROCESS_ROLE:
    task === "refresh"
      ? "control"
      : task === "audit" || task === "diff" || task === "purposes"
        ? "web"
        : "worker",
});
process.argv.splice(2, 1);
void tasks[task]();
