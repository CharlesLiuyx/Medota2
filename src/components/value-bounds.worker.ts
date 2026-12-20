import {
  valueBounds,
  type BoundContext,
  type BoundTarget,
} from "@/presentation/value-bounds";
let context: BoundContext;
self.onmessage = ({
  data,
}: {
  data: { context?: BoundContext; id: number; target: BoundTarget };
}) => {
  if (data.context) context = data.context;
  try {
    const result = valueBounds(data.target, context);
    self.postMessage({ id: data.id, result });
  } catch {
    self.postMessage({ id: data.id, error: true });
  }
};
