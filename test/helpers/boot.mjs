// Boots the real Moments page (moments.html + moments.js) inside jsdom with a
// stubbed WebExtension API, so the page can be driven exactly as a user would.
// Nothing in src/ is modified or mocked beyond the `browser` global.

import { JSDOM } from "jsdom";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGE_DIR = path.join(HERE, "..", "..", "src", "moments");

const HTML = fs.readFileSync(path.join(PAGE_DIR, "moments.html"), "utf8");
const SCRIPT = fs.readFileSync(path.join(PAGE_DIR, "moments.js"), "utf8");

let counter = 0;

/** Builds a moment with sane defaults; override whatever the test cares about. */
export function makeMoment(overrides = {}) {
  counter += 1;
  return {
    id: `id-${counter}`,
    videoId: `vid${counter}`,
    url: `https://www.youtube.com/watch?v=vid${counter}&t=${counter * 10}s`,
    timestamp: counter * 10,
    title: `Video ${counter}`,
    channelName: `Channel ${counter}`,
    channelUrl: `https://www.youtube.com/@channel${counter}`,
    note: `Note ${counter}`,
    savedAt: 1_700_000_000_000 + counter * 1000,
    ...overrides,
  };
}

/** `n` moments, oldest first. */
export function makeMoments(n, overrides = () => ({})) {
  return Array.from({ length: n }, (_, i) => makeMoment(overrides(i)));
}

export async function bootMoments({
  moments = [],
  pageSize,
  version = "1.2.0",
  confirmDeletes = true,
} = {}) {
  const store = { moments: structuredClone(moments) };
  if (pageSize !== undefined) store.pageSize = pageSize;

  const dom = new JSDOM(HTML, {
    runScripts: "outside-only",
    pretendToBeVisual: true,
    url: "moz-extension://test/src/moments/moments.html",
  });
  const { window } = dom;

  const changeListeners = [];
  const opened = [];
  const downloads = [];
  const clipboard = [];
  const prompts = [];

  window.browser = {
    storage: {
      local: {
        get: async (keys) => {
          const wanted = Array.isArray(keys) ? keys : [keys];
          const out = {};
          for (const k of wanted) if (k in store) out[k] = structuredClone(store[k]);
          return out;
        },
        set: async (obj) => {
          Object.assign(store, structuredClone(obj));
        },
      },
      onChanged: { addListener: (fn) => changeListeners.push(fn) },
    },
    runtime: { getManifest: () => ({ version }) },
  };

  window.open = (url) => {
    opened.push(url);
    return null;
  };
  window.confirm = () => confirmDeletes;
  window.prompt = (msg) => {
    prompts.push(msg);
    return "";
  };
  Object.defineProperty(window.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (text) => clipboard.push(text) },
  });

  // Export builds a blob URL and clicks an <a download>. Capture the payload
  // and neuter the click, which jsdom cannot navigate.
  window.URL.createObjectURL = (blob) => {
    downloads.push(blob);
    return "blob:mock";
  };
  window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function noNavigate() {};

  window.eval(SCRIPT);
  await tick(window);

  const $ = (sel) => window.document.querySelector(sel);
  const $$ = (sel) => [...window.document.querySelectorAll(sel)];

  return {
    window,
    document: window.document,
    store,
    $,
    $$,

    /** Rendered moment cards, in display order. */
    items: () => $$(".item"),
    /** The headline text of each rendered card. */
    headlines: () => $$(".item .label").map((n) => n.textContent),
    count: () => $("#count").textContent,
    emptyHeading: () => {
      const empty = $(".empty");
      return empty && !empty.hidden ? empty.querySelector("h2").textContent : null;
    },
    status: () => ($("#status").hidden ? null : $("#status").textContent),
    pagerVisible: () => !$("#pager").hidden,
    pagerLabels: () => $$(".pager__btn").map((b) => b.textContent),
    currentPage: () => $(".pager__btn--current")?.textContent ?? null,

    click: (elOrSel) => {
      const el = typeof elOrSel === "string" ? $(elOrSel) : elOrSel;
      el.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
      return tick(window);
    },
    type: (sel, value) => {
      const el = $(sel);
      el.value = value;
      el.dispatchEvent(new window.Event("input", { bubbles: true }));
      return tick(window);
    },
    choose: (sel, value) => {
      const el = $(sel);
      el.value = value;
      el.dispatchEvent(new window.Event("change", { bubbles: true }));
      return tick(window);
    },

    /** Simulates picking a file in the hidden import input. */
    importJSON: async (text) => {
      const input = $("#importFile");
      const file = { name: "import.json", text: async () => text };
      Object.defineProperty(input, "files", { configurable: true, value: [file] });
      input.dispatchEvent(new window.Event("change", { bubbles: true }));
      await tick(window);
    },

    /** Simulates another page (or the content script) writing to storage. */
    externalChange: async (newMoments) => {
      store.moments = structuredClone(newMoments);
      for (const fn of changeListeners) {
        fn({ moments: { newValue: structuredClone(newMoments) } }, "local");
      }
      await tick(window);
    },

    opened,
    clipboard,
    prompts,
    exported: () => downloads,
    close: () => window.close(),
  };
}

/** Lets pending microtasks and 0ms timers flush. */
export function tick(window, ms = 0) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
