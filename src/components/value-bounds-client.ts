import type {
  BoundContext,
  BoundTarget,
  valueBounds,
} from "@/presentation/value-bounds";
type Result = ReturnType<typeof valueBounds>;
export class BoundsClient {
  private worker?: Worker;
  private pending = new Map<
    number,
    { resolve: (result: Result) => void; reject: () => void }
  >();
  private results = new Map<string, Promise<Result>>();
  private id = 0;
  constructor(private context: BoundContext) {}
  close() {
    this.worker?.terminate();
    this.worker = undefined;
    for (const p of this.pending.values()) p.reject();
    this.pending.clear();
    this.results.clear();
  }
  get(target: BoundTarget) {
    const key =
      "stat" in target
        ? target.stat
        : [
            target.source.internal_name,
            target.field.toLowerCase(),
            target.preview,
          ].join(":");
    const saved = this.results.get(key);
    if (saved) return saved;
    const request = new Promise<Result>((resolve, reject) => {
      const context = this.worker ? undefined : this.context;
      if (!this.worker) {
        this.worker = new Worker(
          new URL("./value-bounds.worker.ts", import.meta.url),
          { type: "module" },
        );
        this.worker.onerror = () => this.close();
        this.worker.onmessage = ({ data }) => {
          const pending = this.pending.get(data.id);
          this.pending.delete(data.id);
          if (data.error) pending?.reject();
          else pending?.resolve(data.result);
        };
      }
      const id = ++this.id;
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ context, target, id });
    });
    this.results.set(key, request);
    void request.catch(() => this.results.delete(key));
    return request;
  }
}
