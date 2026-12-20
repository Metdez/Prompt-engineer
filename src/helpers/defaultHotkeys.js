// ESM like calendarCacheWindow.js: shared with the renderer, where Vite only
// handles ESM source files; main-process CJS callers load it via Node's
// require(esm) with module-syntax detection.
// Prompt Engine defaults: hold key first (getHoldFailure checks the first key), then the toggle.
export const PLATFORM_DEFAULT_HOTKEYS = { darwin: "RightOption,Alt+Space", win32: "RightAlt,Alt+Space" };
