"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};
const getClientSnapshot = () => false;
const getServerSnapshot = () => true;

/**
 * Renders the inline pre-paint boot script only during SSR / hydration.
 * On client-side renders (e.g. locale switches or not-found fallbacks),
 * it returns null to avoid React 19's "Encountered a script tag while
 * rendering React component" error.
 */
export function BootScript({ id, code }: { id: string; code: string }) {
  const shouldRenderScript = useSyncExternalStore(
    noopSubscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  if (!shouldRenderScript) return null;

  return <script id={id} dangerouslySetInnerHTML={{ __html: code }} />;
}
