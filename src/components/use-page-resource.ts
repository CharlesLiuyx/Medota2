"use client";

import {
  startTransition,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

const subscribe = () => () => {};
const navigating = () => false;
const directVisit = () => true;

export function usePageResource<T>(
  request?: Promise<T>,
  { keepPrevious = true }: { keepPrevious?: boolean } = {},
) {
  // Direct HTML visits include the complete content on the server. On a client
  // navigation leave the controls live. Read the settled promise in React
  // so a failed read still reaches the error boundary for the current page.
  const direct = useSyncExternalStore(subscribe, navigating, directVisit);
  const [source, setSource] = useState(direct ? request : undefined);
  useEffect(() => {
    if (!request || request === source) return;
    let current = true;
    const settled = () => {
      if (current) startTransition(() => setSource(request));
    };
    void request.then(settled, settled);
    return () => {
      current = false;
    };
  }, [request, source]);
  return source && (keepPrevious || source === request) ? use(source) : null;
}
