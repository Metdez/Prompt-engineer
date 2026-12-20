// Shared happy-dom + Vite SSR setup for the Prompt Engine UI tests. Strings come from the real
// en/translation.json, so assertions read the English the user sees.
const assert = require("node:assert/strict");
const React = require("react");
const { createRendererServer } = require("../../lib/rendererTestHarness");

const DOM_GLOBALS = [
  "document",
  "navigator",
  "Node",
  "NodeFilter",
  "Element",
  "HTMLElement",
  "HTMLInputElement",
  "HTMLTextAreaElement",
  "HTMLSelectElement",
  "HTMLVideoElement",
  "HTMLCanvasElement",
  "MutationObserver",
  "getComputedStyle",
  "KeyboardEvent",
  "MouseEvent",
  "PointerEvent",
  "FocusEvent",
  "Event",
  "CustomEvent",
  "ResizeObserver",
  "DOMRect",
  "localStorage",
];

const I18N_MOCK = `
  import en from "/locales/en/translation.json";
  const lookup = (key) => key.split(".").reduce((value, part) => value?.[part], en);
  const t = (key, values = {}) => {
    const text = lookup(key) ?? values.defaultValue;
    if (typeof text !== "string") return key;
    return text.replace(/{{\\s*(\\w+)\\s*}}/g, (_, name) => String(values[name] ?? ""));
  };
  export const useTranslation = () => ({ t, i18n: { language: "en" } });
`;

/** Installs a happy-dom window and loads `modules` (paths under src/) through Vite SSR. */
async function setup(t, prefix, modules, storage = {}) {
  const { Window } = await import("happy-dom");
  const win = new Window();
  for (const [k, v] of Object.entries(storage)) win.localStorage.setItem(k, v);
  const define = (name, value) =>
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  define("window", win);
  for (const name of DOM_GLOBALS) define(name, win[name]);
  for (const name of ["requestAnimationFrame", "cancelAnimationFrame"]) {
    define(name, win[name].bind(win));
  }
  define("IS_REACT_ACT_ENVIRONMENT", true);
  const cleanups = [];
  // Unmount before the window closes; node:test runs after-hooks in registration order.
  t.after(async () => {
    for (const c of cleanups.reverse()) await c();
    await win.happyDOM.close();
  });
  const vite = await createRendererServer(t, {
    cachePrefix: `pe-ui-${prefix}-`,
    noExternal: ["react-i18next"],
    mockModules: { "react-i18next": I18N_MOCK },
  });
  const loaded = {};
  for (const m of modules) Object.assign(loaded, await vite.ssrLoadModule(m));
  return { win, cleanups, ...loaded };
}

async function mount({ win, cleanups }, element) {
  const { createRoot } = require("react-dom/client");
  const container = win.document.createElement("div");
  win.document.body.appendChild(container);
  const root = createRoot(container);
  let mounted = true;
  const unmount = async () => {
    if (!mounted) return;
    mounted = false;
    await React.act(async () => root.unmount());
    container.remove();
  };
  cleanups.push(unmount);
  await React.act(async () => root.render(element));
  return {
    container,
    unmount,
    render: (next) => React.act(async () => root.render(next)),
  };
}

const text = (win) => win.document.body.textContent;

const buttonByText = (win, name) =>
  [...win.document.querySelectorAll("button")].find(
    (b) => b.textContent.trim() === name || b.getAttribute("aria-label") === name
  );

const click = (win, name) =>
  React.act(async () => {
    const b = buttonByText(win, name);
    assert.ok(b, `button "${name}"`);
    b.click();
  });

const setValue = (win, el, value) =>
  React.act(async () => {
    const proto =
      el.tagName === "TEXTAREA"
        ? win.HTMLTextAreaElement.prototype
        : el.tagName === "SELECT"
          ? win.HTMLSelectElement.prototype
          : win.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, String(value));
    el.dispatchEvent(
      new win.Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })
    );
  });

const flush = () => React.act(async () => new Promise((r) => setTimeout(r, 0)));

module.exports = { setup, mount, text, buttonByText, click, setValue, flush };
