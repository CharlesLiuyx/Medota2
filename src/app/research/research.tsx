"use client";
import { useState, type ReactNode } from "react";
import { DataTable } from "@/components/ui/data-table";
import { CompactSelect } from "@/components/ui/compact-select";
import { useTranslations } from "@/i18n/provider";
import {
  compare,
  defaults,
  question,
  type Question,
  type MapInput,
  type HeroInput,
  type CatalogEvidence,
  type Report,
} from "@/domain/research/studies";
import {
  measure,
  observationForm,
  reproduce,
  type Sample,
} from "@/domain/research/evidence";

const branches = ["A", "B"] as const;
const panel = "rounded-md bg-[var(--surface-panel)] p-4";
const button =
  "rounded border border-[var(--border-strong)] px-3 py-2 text-sm hover:bg-[var(--surface-hover)]";
const muted = "text-xs leading-5 text-[var(--text-secondary)]";
const fmt = (n: number | null) =>
  n === null ? "—" : String(Number(n.toFixed(3)));
const seconds = (n: number | null) => (n === null ? "—" : fmt(n / 1000) + " s");

function Numeric({
  label,
  value,
  min = 0,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid min-w-0 gap-1 text-xs text-[var(--text-secondary)]">
      {label}
      <input
        className="w-full rounded border border-[var(--border-default)] bg-[var(--surface-sunken)] px-2 py-2 text-sm text-[var(--text-primary)] invalid:border-[var(--status-danger)]"
        type="number"
        required
        min={min}
        max={max}
        step="1"
        value={Number.isNaN(value) ? "" : value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  );
}

function Results({ report }: { report: Report }) {
  const t = useTranslations();
  const row = (title: string, read: (branch: Report["A"]) => ReactNode) => (
    <tr className="border-t border-[var(--border-subtle)]">
      <th className="py-2 text-left font-normal text-[var(--text-secondary)]">
        {title}
      </th>
      {branches.map((b) => (
        <td key={b}>{read(report[b])}</td>
      ))}
    </tr>
  );
  const names = {
    depart: t("出发"),
    seen: t("对手发现"),
    arrive: t("抵达"),
    block: t("对手封锁"),
    expire: t("时限结束"),
  };
  return (
    <>
      <section className={panel}>
        <h2 className="mb-2 font-semibold">{t("承伤与抵达时间")}</h2>
        <DataTable className="w-full table-fixed text-right text-sm">
          <thead>
            <tr>
              <th className="w-[42%] text-left">{t("局部指标")}</th>
              <th className="py-2">A</th>
              <th>B</th>
            </tr>
          </thead>
          <tbody>
            {row(t("生命值"), (b) => fmt(b.stats.health))}
            {row(t("护甲"), (b) => fmt(b.stats.armor))}
            {row(t("满血可承受的物理伤害"), (b) => fmt(b.stats.physicalBudget))}
            {row(t("移动速度"), (b) => fmt(b.stats.speed))}
            {row(t("抵达时间"), (b) => seconds(b.run?.state.arrived ?? null))}
            {row(t("抵达时的时间余量"), (b) =>
              b.margin === null ? (
                "—"
              ) : (
                <strong
                  className={
                    b.margin > 0
                      ? "text-[var(--status-success)]"
                      : "text-[var(--status-warning)]"
                  }
                >
                  {b.margin === 0
                    ? t("同时发生，待核对")
                    : b.margin > 0
                      ? t("提前 {time}", { time: seconds(b.margin) })
                      : t("晚了 {time}", { time: seconds(-b.margin) })}
                </strong>
              ),
            )}
          </tbody>
        </DataTable>
        <p className={muted}>
          {t(
            "承伤按满血和护甲估算，忽略回复与其他减伤。时间余量取封锁和时限中较早的一刻，减去抵达时间。",
          )}
        </p>
      </section>
      <section className={panel}>
        <h2 className="font-semibold">{t("事件顺序")}</h2>
        <p className={muted}>
          {t(
            "从同一时刻计时。假设对手在半程发现英雄，封锁只影响目标能否争取，英雄仍会走到终点。",
          )}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {branches.map((key) => (
            <div key={key}>
              <h3 className="mb-1 text-sm font-bold">{key}</h3>
              <ol>
                {report[key].run?.history.map(({ id, at, event }) => (
                  <li
                    key={id}
                    className="flex flex-wrap justify-between gap-x-2 border-l-2 border-[var(--border-strong)] py-1 pl-2 text-xs"
                  >
                    <span
                      className={
                        event.kind === "arrive"
                          ? "font-bold text-[var(--accent-hover)]"
                          : ""
                      }
                    >
                      {names[event.kind]}
                    </span>
                    <span>{seconds(at)}</span>
                  </li>
                )) ?? "—"}
              </ol>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export function Research({
  initialHero,
  catalog,
  heroes,
  map,
}: {
  catalog: CatalogEvidence;
  initialHero: string;
  heroes: HeroInput[];
  map: MapInput | null;
}) {
  const t = useTranslations();
  const [q, setQ] = useState(() => defaults(initialHero));
  const [samples, setSamples] = useState<Sample[]>([]);
  const [notice, setNotice] = useState("");
  const hero = heroes.find((h) => h.internal_name === q.hero)!;
  const route = q.route;
  const valid = question.safeParse(q).success;
  const report = valid ? compare(q, hero, catalog, map) : null;
  const readings = report ? samples.map((s) => measure(report, s)) : [];
  function update(changes: Partial<Question>) {
    setQ({ ...q, ...changes });
    setSamples([]);
    setNotice("");
  }
  function download() {
    if (!report) return;
    const data = {
      ...report,
      observations: samples,
      template: observationForm(report),
      comparisons: readings,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "medota2-" + q.hero + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function load(file: File) {
    try {
      if (file.size > 1024 * 1024) throw new Error("File too large");
      const { result, observations } = reproduce(
        JSON.parse(await file.text()),
        heroes,
        catalog,
        map,
      );
      setQ(result.input);
      setSamples(observations.map((o) => o.actual));
      setNotice(t("已用当前版本的资料重新计算。"));
    } catch {
      setNotice(
        t(
          "无法复算。请核对文件格式、游戏版本、地图与实测条件，文件须小于 1 MiB。",
        ),
      );
    }
  }
  const kind = {
    tower: t("防御塔"),
    fountain: t("泉水"),
    gate: t("双生之门"),
    rune: t("神符"),
  };
  const metric = {
    health: t("生命值"),
    armor: t("护甲"),
    speed: t("移动速度"),
    seenMs: t("发现时间（毫秒）"),
    arrivalMs: t("抵达时间（毫秒）"),
  };
  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-6 tabular-nums">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{t("对局研究")}</h1>
          <p className={muted}>
            {t(
              "比较同一英雄的两种选择，判断能承受多少伤害、能否赶在目标关闭前抵达。",
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className={button + " cursor-pointer focus-within:outline"}>
            {t("导入并复算")}
            <input
              className="sr-only"
              type="file"
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void load(file);
              }}
            />
          </label>
          <button className={button} disabled={!report} onClick={download}>
            {t("导出研究记录")}
          </button>
        </div>
      </header>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          <section className={panel + " grid gap-3"}>
            <h2 className="font-semibold">{t("共同起点")}</h2>
            <div className="flex flex-wrap items-end gap-4">
              <CompactSelect
                label={t("英雄")}
                value={q.hero}
                onValueChange={(hero) => update({ hero })}
              >
                {heroes.map((h) => (
                  <option key={h.internal_name} value={h.internal_name}>
                    {h.name}
                  </option>
                ))}
              </CompactSelect>
              <div className="w-24">
                <Numeric
                  label={t("英雄等级")}
                  min={1}
                  max={30}
                  value={q.level}
                  onChange={(level) => update({ level })}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CompactSelect
                label={t("距离来源")}
                value={route.kind}
                onValueChange={(v) => {
                  if (v === "straight" && map)
                    update({
                      route: {
                        kind: "straight",
                        from: map.points[0].id,
                        to: map.points[1].id,
                        revision: map.revision,
                      },
                    });
                  else update({ route: { kind: "manual", distance: 3000 } });
                }}
              >
                <option value="manual">{t("手动输入")}</option>
                <option value="straight" disabled={!map}>
                  {t("地图直线距离")}
                </option>
              </CompactSelect>
              {route.kind === "straight" &&
                map &&
                (["from", "to"] as const).map((side) => (
                  <CompactSelect
                    key={side}
                    label={side === "from" ? t("起点") : t("终点")}
                    value={route[side]}
                    onValueChange={(id) =>
                      update({ route: { ...route, [side]: id } })
                    }
                  >
                    {map.points.map((p) => (
                      <option
                        value={p.id}
                        key={p.id}
                        disabled={
                          route[side === "from" ? "to" : "from"] === p.id
                        }
                      >
                        {kind[p.kind] +
                          " (" +
                          Math.round(p.x) +
                          ", " +
                          Math.round(p.y) +
                          ")"}
                      </option>
                    ))}
                  </CompactSelect>
                ))}
            </div>
            {route.kind === "manual" ? (
              <Numeric
                label={t("行程距离")}
                min={1}
                max={100000}
                value={route.distance}
                onChange={(distance) =>
                  update({ route: { kind: "manual", distance } })
                }
              />
            ) : (
              <p className={muted}>
                {t("直线距离 {value}，未考虑地形和绕路。", {
                  value: fmt(report?.route.distance ?? null),
                })}
              </p>
            )}
            {!map && (
              <p className={muted}>
                {t("当前构建没有可用的地图点位，可手动输入距离。")}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Numeric
                label={t("目标时限（秒）")}
                min={1}
                max={3600}
                value={q.deadline}
                onChange={(deadline) => update({ deadline })}
              />
              {q.reaction !== null && (
                <Numeric
                  label={t("发现后多久封锁（秒）")}
                  min={1}
                  max={300}
                  value={q.reaction}
                  onChange={(reaction) => update({ reaction })}
                />
              )}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={q.reaction !== null}
                onChange={(e) =>
                  update({ reaction: e.target.checked ? 5 : null })
                }
              />
              {t("对手发现后会封锁目标")}
            </label>
          </section>
          <section className={panel}>
            <h2 className="font-semibold">{t("比较选择")}</h2>
            <p className={muted}>
              {t(
                "填写固定加成和出发前的等待时间。两组数值均为假设，未计入装备成本。",
              )}
            </p>
            {branches.map((b) => (
              <fieldset
                key={b}
                className="mt-3 grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4"
              >
                <legend className="mb-1 text-sm font-bold">{b}</legend>
                {(["strength", "agility", "speed", "delay"] as const).map(
                  (k) => (
                    <Numeric
                      key={k}
                      label={
                        {
                          strength: t("额外力量"),
                          agility: t("额外敏捷"),
                          speed: t("额外移速"),
                          delay: t("等待（秒）"),
                        }[k]
                      }
                      value={q[b][k]}
                      max={k === "delay" ? 300 : k === "speed" ? 450 : 200}
                      onChange={(value) =>
                        update({ [b]: { ...q[b], [k]: value } })
                      }
                    />
                  ),
                )}
              </fieldset>
            ))}
          </section>
        </div>
        <div className="grid min-w-0 gap-4" aria-live="polite">
          {!report ? (
            <p role="alert">{t("请按输入框的范围填写整数。")}</p>
          ) : !report.A.stats.supported ? (
            <p>{t("该版本的属性换算待核对，暂不计算派生面板。")}</p>
          ) : (
            <Results report={report} />
          )}
        </div>
      </div>
      <section className={panel + " space-y-2"}>
        <h2 className="font-semibold">{t("依据与实测核对")}</h2>
        <p className={muted}>
          {catalog.patch} · {t("客户端")} {catalog.client_version} ·{" "}
          {catalog.source_commit.slice(0, 10)} ·{" "}
          {t(
            "按版本资料估算。匀速移动与对手反应是假设，局部指标不能直接换算成胜率。",
          )}
        </p>
        <p className={muted}>
          {t(
            "导出后，将 template 复制到 observations 数组，填写分支、来源、记录编号、视角及实测值，再导入核对。未观测的值保留 null。修改条件后需重新核对。",
          )}
        </p>
        {!readings.length && <p className={muted}>{t("尚无同条件实测。")}</p>}
        {readings.map(({ actual, firstDifference, checks }, i) => (
          <div key={i} className="space-y-1 break-words text-sm">
            <p>
              {actual.branch} · {actual.reference} · {actual.perspective} ·{" "}
              {firstDifference
                ? t("首个差异为 {field}", { field: metric[firstDifference] })
                : checks.some((c) => c.difference !== null)
                  ? t("已核对项未发现差异")
                  : t("暂无可比数据")}
            </p>
            {checks.map((c) => (
              <p key={c.field} className={muted}>
                {metric[c.field]} ·{" "}
                {t("预测 {predicted}，实测 {observed}，差值 {difference}", {
                  predicted: fmt(c.expected),
                  observed: fmt(c.observed),
                  difference: fmt(c.difference),
                })}
              </p>
            ))}
          </div>
        ))}
      </section>
    </main>
  );
}
