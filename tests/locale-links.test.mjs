import test from "node:test";
import assert from "node:assert/strict";
import { resolveLocalizedHref } from "../src/lib/i18n/locales.ts";
import * as locales from "../src/lib/i18n/locales.ts";
import { readFileSync } from "node:fs";
import ts from "typescript";

test("home and internal links follow the URL even with a stale store", () => {
  assert.equal(resolveLocalizedHref("/", "/ar", "en"), "/ar");
  assert.equal(resolveLocalizedHref("/", "/en", "ar"), "/en");
  assert.equal(resolveLocalizedHref("/login", "/ar", "en"), "/ar/login");
  assert.equal(resolveLocalizedHref("/dashboard", "/en/dashboard", "ar"), "/en/dashboard");
});

test("explicit destination locales take precedence", () => {
  assert.equal(resolveLocalizedHref("/en/login", "/ar", "ar"), "/en/login");
  assert.equal(resolveLocalizedHref("/ar/dashboard", "/en", "en"), "/ar/dashboard");
});

test("links follow each switched URL before store synchronization", () => {
  assert.equal(resolveLocalizedHref("/login", "/en", "ar"), "/en/login");
  assert.equal(resolveLocalizedHref("/login", "/ar", "en"), "/ar/login");
  assert.equal(resolveLocalizedHref("/", null, "ar"), "/ar");
});

test("overlapping switches retain the newest locale until the router confirms it", () => {
  const source = readFileSync(new URL("../src/lib/router.tsx", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  let pathname = "/en";
  let effects = [];
  const pushes = [];
  const listeners = new Map();
  const router = { push: (url) => pushes.push(url), replace: (url) => pushes.push(url) };
  const mockWindow = {
    location: { pathname, search: "?tab=1", hash: "#details" },
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: (name) => listeners.delete(name),
  };
  const create = (initializer) => {
    let state;
    const set = (update) => { state = { ...state, ...update }; };
    const store = (selector) => selector(state);
    store.getState = () => state;
    store.setState = set;
    state = initializer(set);
    return store;
  };
  const load = (name) => {
    if (name === "react") return { useEffect: (fn) => effects.push(fn), useCallback: (fn) => fn };
    if (name === "next/navigation") return { usePathname: () => pathname, useRouter: () => router };
    if (name === "zustand") return { create };
    if (name === "@/lib/i18n/locales") return locales;
    return {};
  };
  const exports = {};
  const previousWindow = globalThis.window;
  globalThis.window = mockWindow;
  try {
    new Function("require", "exports", compiled)(load, exports);
    const render = () => {
      effects = [];
      exports.RouterSync({});
      return effects.slice();
    };
    const commit = (path) => {
      pathname = path;
      mockWindow.location.pathname = path;
      render().forEach((effect) => effect());
    };
    render().forEach((effect) => effect());
    exports.switchLocaleRoute("ar");
    const oldEffects = render();
    assert.equal(pushes.at(-1), "/ar?tab=1#details");
    exports.navigate("/login?next=1#form");
    assert.equal(pushes.at(-1), "/ar/login?next=1#form");
    exports.switchLocaleRoute("en");
    const newest = exports.useRouterStore.getState().pendingLocale;
    oldEffects.forEach((effect) => effect());
    assert.equal(exports.useRouterStore.getState().pendingLocale, newest);
    commit("/ar");
    assert.equal(exports.useRouterStore.getState().pendingLocale, newest);
    exports.navigate("/dashboard");
    assert.equal(pushes.at(-1), "/en/dashboard");
    commit("/en/dashboard");
    assert.equal(exports.useRouterStore.getState().pendingLocale, null);
    exports.switchLocaleRoute("ar");
    exports.navigate("/en/login?x=1#form");
    assert.equal(pushes.at(-1), "/en/login?x=1#form");
    commit("/en/login");
    assert.equal(exports.useRouterStore.getState().pendingLocale, null);
    exports.switchLocaleRoute("ar");
    mockWindow.location.pathname = "/en";
    listeners.get("popstate")();
    commit("/en");
    assert.equal(exports.useRouterStore.getState().pendingLocale, null);
    assert.equal(exports.useRouterStore.getState().locale, "en");
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
