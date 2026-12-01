const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function createBrowserContext(urlStr = 'https://codeforces.com/problemset/problem/1/A') {
  const noop = () => {};
  const noopAsync = async () => ({});
  const elStub = () => ({
    style: { setProperty: noop, removeProperty: noop },
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    dataset: {},
    setAttribute: noop,
    removeAttribute: noop,
    getAttribute: () => null,
    appendChild: noop,
    append: noop,
    insertBefore: noop,
    remove: noop,
    addEventListener: noop,
    removeEventListener: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    getBoundingClientRect: () => ({ width: 0, height: 0, left: 0, top: 0 })
  });

  const ctx = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    Object,
    Array,
    Number,
    String,
    Boolean,
    Set,
    Map,
    Promise,
    JSON,
    URL,
    URLSearchParams,
    Error,
    TypeError,
    RegExp,
    DOMParser: function () {
      return { parseFromString: () => ({ documentElement: null }) };
    },
    navigator: { onLine: true, clipboard: { writeText: noopAsync } },
    location: new URL(urlStr),
    history: { pushState: noop, replaceState: noop },
    document: {
      readyState: 'complete',
      documentElement: elStub(),
      body: elStub(),
      head: elStub(),
      addEventListener: noop,
      removeEventListener: noop,
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: () => null,
      createElement: elStub,
      createElementNS: elStub,
      createDocumentFragment: elStub
    },
    MutationObserver: function () {
      return { observe: noop, disconnect: noop };
    },
    Audio: function () {
      return { play: noopAsync };
    },
    fetch: async () => ({ ok: false, json: noopAsync, text: async () => '' }),
    chrome: {
      runtime: {
        id: 'test-ext',
        onMessage: { addListener: noop },
        onStartup: { addListener: noop },
        onInstalled: { addListener: noop },
        getURL: (p) => p,
        getManifest: () => ({ version: '2.1.0' }),
        sendMessage: noopAsync
      },
      storage: {
        local: { get: noopAsync, set: noopAsync, remove: noopAsync },
        onChanged: { addListener: noop }
      },
      alarms: {
        create: async () => {},
        clear: async () => {},
        getAll: async () => [],
        onAlarm: { addListener: noop }
      },
      notifications: {
        create: noop,
        clear: noopAsync,
        getAll: noopAsync,
        onClicked: { addListener: noop },
        onButtonClicked: { addListener: noop }
      },
      action: { setBadgeText: noopAsync, setBadgeBackgroundColor: noopAsync },
      tabs: { query: async () => [], create: noop, sendMessage: noopAsync }
    },
    addEventListener: noop,
    removeEventListener: noop,
    matchMedia: () => ({ matches: false, addEventListener: noop }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: noop
  };

  ctx.window = ctx;
  ctx.self = ctx;
  ctx.globalThis = ctx;
  ctx.importScripts = (...paths) => {
    for (const rel of paths) {
      const full = path.join(ROOT, rel);
      vm.runInContext(fs.readFileSync(full, 'utf8'), ctx, { filename: rel });
    }
  };
  return vm.createContext(ctx);
}

function getPopupScripts() {
  const html = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
  return [...html.matchAll(/<script\s+src="([^"]+)"><\/script>/gi)].map((m) => m[1]);
}

describe('extension script bundle integrity', () => {
  test('popup.html scripts load cleanly in shared global scope', () => {
    const scripts = getPopupScripts();
    expect(scripts).toContain('popup.js');
    const ctx = createBrowserContext('chrome-extension://test-ext/popup.html');
    for (const file of scripts) {
      expect(() => {
        vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
      }).not.toThrow();
    }
  });

  test('background.js and its imported scripts load cleanly together', () => {
    const ctx = createBrowserContext('chrome-extension://test-ext/background.js');
    expect(() => {
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'background.js'), 'utf8'), ctx, {
        filename: 'background.js'
      });
    }).not.toThrow();
  });

  test('every manifest content_scripts bundle loads cleanly in shared global scope', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
    for (const entry of manifest.content_scripts) {
      const origin = entry.matches[0].replace('*', 'problemset/problem/1/A');
      const ctx = createBrowserContext(origin);
      for (const file of entry.js || []) {
        expect(() => {
          vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
        }).not.toThrow();
      }
    }
  });
});
