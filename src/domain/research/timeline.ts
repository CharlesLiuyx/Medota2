/** Relative time in integer milliseconds. Each tick reads one snapshot and
 * commits disjoint fields atomically. A coupled rule must own shared writes. */
export type Scheduled<E> = { at: number; event: E };
type Pending<E> = Scheduled<E> & { id: number; cause: number | null };
type Effect<S, E> = { patch?: Partial<S>; schedule?: Scheduled<E>[] };
export type Rule<S, E> = {
  revision: string;
  apply: (state: Readonly<S>, event: E, at: number) => Effect<S, E> | undefined;
};
export type Checkpoint<S, E> = {
  schema: 1;
  rules: string[];
  initial: S;
  state: S;
  through: number;
  pending: Pending<E>[];
  history: (Pending<E> & {
    effects: { rule: string; patch: Partial<S>; scheduled: number[] }[];
  })[];
  branches: { name: string; after: number; actions: number[] }[];
  nextId: number;
};

// Keep records portable. Reject silent conversion of NaN, undefined, etc.
function copy<T>(input: T): T {
  const json = JSON.stringify(input, (_, v) => {
    if (
      v === null ||
      typeof v === "string" ||
      typeof v === "boolean" ||
      Number.isFinite(v) ||
      Array.isArray(v) ||
      (typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype)
    )
      return v;
    throw new Error("Expected plain JSON data");
  });
  return JSON.parse(json);
}

export function timeline<S extends object, E>(rules: readonly Rule<S, E>[]) {
  const revisions = rules.map((r) => r.revision);
  if (
    new Set(revisions).size !== rules.length ||
    revisions.some((r) => !r.trim())
  )
    throw new Error("Each rule needs a unique revision");

  function enqueue(
    run: Checkpoint<S, E>,
    actions: Scheduled<E>[],
    cause: number | null,
  ) {
    return actions.map((action) => {
      if (!Number.isSafeInteger(action.at) || action.at <= run.through)
        throw new Error("Action must follow the last settled tick");
      const id = run.nextId++;
      run.pending.push({ ...copy(action), cause, id });
      return id;
    });
  }
  function start(initial: S, actions: Scheduled<E>[] = []): Checkpoint<S, E> {
    const run: Checkpoint<S, E> = {
      schema: 1,
      rules: [...revisions],
      initial: copy(initial),
      state: copy(initial),
      through: -1,
      pending: [],
      history: [],
      branches: [],
      nextId: 1,
    };
    enqueue(run, actions, null);
    return run;
  }
  function resume(source: Checkpoint<S, E>) {
    if (
      source.schema !== 1 ||
      JSON.stringify(source.rules) !== JSON.stringify(revisions)
    )
      throw new Error("Incompatible rule revisions");
    return copy(source);
  }
  function fork(
    source: Checkpoint<S, E>,
    name: string,
    actions: Scheduled<E>[],
  ) {
    const run = resume(source);
    run.branches.push({
      name,
      after: run.through,
      actions: enqueue(run, actions, null),
    });
    return run;
  }
  function advance(source: Checkpoint<S, E>, until?: number) {
    const run = resume(source);
    if (
      until !== undefined &&
      (!Number.isSafeInteger(until) || until < run.through)
    )
      throw new Error("Invalid horizon");
    while (run.pending.length) {
      run.pending.sort((a, b) => a.at - b.at || a.id - b.id);
      const at = run.pending[0].at;
      if (until !== undefined && at > until) break;
      if (at <= run.through) throw new Error("Stale event");
      run.through = at;
      const writes = new Map<string, unknown>();
      while (run.pending[0]?.at === at) {
        if (run.history.length >= 10000)
          throw new Error("Event budget exceeded");
        const item = run.pending.shift()!;
        const effects = [];
        for (const rule of rules) {
          const effect = rule.apply(copy(run.state), copy(item.event), at);
          if (!effect) continue;
          const patch = copy(effect.patch ?? {});
          for (const [key, value] of Object.entries(patch)) {
            if (!Object.hasOwn(run.initial, key))
              throw new Error("Undeclared state field: " + key);
            if (writes.has(key))
              throw new Error("Concurrent writes at " + at + " ms: " + key);
            writes.set(key, value);
          }
          effects.push({
            rule: rule.revision,
            patch,
            scheduled: enqueue(run, effect.schedule ?? [], item.id),
          });
        }
        if (!effects.length)
          throw new Error("No rule handled event " + item.id);
        run.history.push({ ...item, effects });
      }
      run.state = { ...run.state, ...Object.fromEntries(writes) };
    }
    if (until !== undefined) run.through = until;
    return run;
  }
  return { start, fork, advance };
}
