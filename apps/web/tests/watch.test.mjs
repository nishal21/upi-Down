import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import vm from "node:vm";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(path.join(web, "package.json"));
const ts = req("typescript");

function resolveFile(spec, from) {
  let base;
  if (spec.startsWith("@/")) base = path.join(web, "src", spec.slice(2));
  else if (spec === "@upi-down/shared") base = path.resolve(web, "../../packages/shared/src/index.ts");
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else return null;
  for (const candidate of [base, base + ".ts", base + ".tsx", path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  throw new Error("Cannot resolve " + spec + " from " + from);
}

function transpile(file) {
  const source = fs.readFileSync(file, "utf8");
  return ts.transpileModule(source, {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => void data.set(k, String(v)),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
  };
}

function app(localStorage) {
  const win = new EventTarget();
  const context = vm.createContext({
    console, window: win, localStorage, navigator: { languages: ["en"] },
    process: { env: {} }, Date, Map, Set, Object, JSON, Promise,
    addEventListener: win.addEventListener.bind(win),
    removeEventListener: win.removeEventListener.bind(win),
  });
  const cache = new Map();
  const mocks = {
    sonner: { toast: Object.assign(() => {}, { success() {}, error() {}, message() {} }) },
    "@/lib/live": { useLive: () => ({ snapshot: null, stale: false }) },
  };
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} };
    cache.set(file, module);
    const localRequire = (spec) => {
      if (spec in mocks) return mocks[spec];
      const resolved = resolveFile(spec, file);
      return resolved ? load(resolved) : req(spec);
    };
    const fn = vm.runInContext("(function(require,module,exports){" + transpile(file) + "\n})", context, { filename: file });
    fn(localRequire, module, module.exports);
    return module.exports;
  }
  return (rel) => load(path.join(web, "src", rel));
}

const snapshot = (status) => ({
  updatedAt: new Date().toISOString(),
  degraded: false,
  banks: [{ id: "sbi", status, total: status === "unknown" ? 0 : 20, counts: { failed: 0, pending: 0, slow: 0 }, spark: [] }],
  apps: [],
  recent: [],
});

test("watch persists across reloads and unwatching persists", () => {
  const storage = memoryStorage();
  let w = app(storage)("lib/watches.ts");
  w.startWatching("sbi", "unknown");
  w.startWatching("hdfc", "down");

  w = app(storage)("lib/watches.ts");
  assert.equal(w.getWatch("sbi").startStatus, "unknown");
  assert.equal(w.getWatch("hdfc").startStatus, "down");

  w.stopWatching("sbi");
  w = app(storage)("lib/watches.ts");
  assert.equal(w.getWatch("sbi"), undefined);
  assert.ok(w.getWatch("hdfc"));
});

test("saved watcher alerts once, including changes while the app was closed", () => {
  const storage = memoryStorage();
  app(storage)("lib/watches.ts").startWatching("sbi", "down");
  const w = app(storage)("lib/watches.ts");
  assert.equal(w.checkWatches(snapshot("slow")).length, 0);
  const alerts = w.checkWatches(snapshot("ok"));
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, "recovered");
  assert.equal(w.checkWatches(snapshot("ok")).length, 0);

  w.startWatching("sbi", "unknown");
  w.stopWatching("sbi");
  assert.equal(w.checkWatches(snapshot("down")).length, 0);
  w.startWatching("sbi", "unknown");
  assert.equal(w.checkWatches(snapshot("down"))[0].kind, "down");
});

test("watch handles corrupt storage and changes from another tab", () => {
  const storage = memoryStorage();
  storage.setItem("upidown-watched-banks", "{bad");
  const a = app(storage)("lib/watches.ts");
  assert.equal(Object.keys(a.readWatches()).length, 0);
  const b = app(storage)("lib/watches.ts");
  a.startWatching("sbi", "ok");
  b.startWatching("hdfc", "ok");
  assert.deepEqual(Object.keys(a.readWatches()).sort(), ["hdfc", "sbi"]);
});

test("pinned banks persist across reloads and tabs", () => {
  const storage = memoryStorage();
  const a = app(storage)("lib/favorites.ts");
  a.pinFavorites(["sbi"]);
  const b = app(storage)("lib/favorites.ts");
  b.pinFavorites(["hdfc"]);
  a.pinFavorites(["icici"]);
  const saved = JSON.parse(storage.getItem("upidown-favorites"));
  assert.deepEqual(saved.sort(), ["hdfc", "icici", "sbi"]);
  assert.deepEqual(Array.from(app(storage)("lib/store.ts").createStored("upidown-favorites", []).read()).sort(), saved);
});

test("pinned bank alerts notify on down and recovery only while enabled", () => {
  const storage = memoryStorage();
  const load = app(storage);
  load("lib/favorites.ts").pinFavorites(["sbi"]);
  const a = load("lib/alerts.ts");
  assert.equal(a.checkPinned(snapshot("down")).length, 0);
  a.setPinnedAlerts(true, snapshot("ok"));
  assert.equal(a.checkPinned(snapshot("down"))[0].kind, "down");
  const b = app(storage)("lib/alerts.ts");
  assert.equal(b.checkPinned(snapshot("down")).length, 0);
  assert.equal(b.checkPinned(snapshot("unknown")).length, 0);
  assert.equal(b.checkPinned(snapshot("ok"))[0].kind, "recovered");
  b.setPinnedAlerts(false, null);
  assert.equal(b.checkPinned(snapshot("down")).length, 0);
  storage.setItem("upidown-pinned-baseline", "{broken");
  const c = app(storage)("lib/alerts.ts");
  c.pinnedAlerts.set(true);
  assert.equal(c.checkPinned(snapshot("down")).length, 0);
});

test("new feature text exists in all 13 languages with matching placeholders", () => {
  const load = app(memoryStorage());
  const { LANGS } = load("lib/i18n.ts");
  const { featureCopy } = load("lib/feature-copy.ts");
  const source = fs.readFileSync(path.join(web, "src/lib/feature-copy.ts"), "utf8");
  const first = source.split('"hi":')[0];
  const keys = Array.from(first.matchAll(/^\s+"([a-zA-Z]+)": "/gm), (m) => m[1]).filter((k) => k !== "en");
  assert.equal(LANGS.length, 13);
  assert.ok(keys.length >= 20);
  for (const { code } of LANGS) {
    for (const key of keys) {
      const value = featureCopy(code)(key);
      const english = featureCopy("en")(key);
      assert.equal(typeof value, "string", code + " " + key);
      assert.ok(value.trim(), code + " " + key);
      assert.deepEqual((value.match(/\{(time|bank|count)\}/g) || []).sort(), (english.match(/\{(time|bank|count)\}/g) || []).sort(), code + " " + key);
    }
  }
});

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, "Google/Chrome/Application/chrome.exe"),
    process.env["PROGRAMFILES(X86)"] && path.join(process.env["PROGRAMFILES(X86)"], "Google/Chrome/Application/chrome.exe"),
    process.env["PROGRAMFILES(X86)"] && path.join(process.env["PROGRAMFILES(X86)"], "Microsoft/Edge/Application/msedge.exe"),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Google/Chrome/Application/chrome.exe"),
  ];
  return candidates.find((p) => p && fs.existsSync(p));
}


function bundle() {
  const entry = path.join(web, "tests", "__entry.tsx");
  const entrySource = [
    'import React, { useState } from "react";',
    'import { createRoot } from "react-dom/client";',
    'import { flushSync } from "react-dom";',
    'import { WatchBank } from "@/components/watch-bank";',
    'import { WatchProvider } from "@/components/watch-provider";',
    'let show;',
    'function App() {',
    '  const [visible, setVisible] = useState(true);',
    '  show = setVisible;',
    '  return React.createElement(WatchProvider, null, visible ? React.createElement(WatchBank, { bankId: "sbi" }) : null);',
    '}',
    'let root = createRoot(document.getElementById("root"));',
    'window.t = {',
    '  mount() { flushSync(() => root.render(React.createElement(App))); },',
    '  panel(v) { flushSync(() => show(v)); },',
    '  remountApp() { flushSync(() => root.unmount()); root = createRoot(document.getElementById("root")); flushSync(() => root.render(React.createElement(App))); },',
    '};',
  ].join("\n");

  const modules = new Map();
  function add(file) {
    const id = path.relative(web, file).replaceAll("\\", "/");
    if (modules.has(id)) return id;
    modules.set(id, "");
    const isEntry = file === entry;
    let source = isEntry
      ? ts.transpileModule(entrySource, {
          fileName: file,
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
        }).outputText
      : transpile(file);

    const live = path.join(web, "src/lib/live.ts");
    if (file === live) {
      source = "const listeners=new Set();let state={snapshot:window.testSnapshot,stale:false,connection:'live'};" +
        "exports.useLive=()=>require('react').useSyncExternalStore(l=>{listeners.add(l);return()=>listeners.delete(l)},()=>state);" +
        "window.setTestSnapshot=s=>{state={...state,snapshot:s};listeners.forEach(l=>l())};";
    }
    if (file === path.join(web, "src/lib/config.ts")) source = 'exports.API_URL="";';

    modules.set(id, "/* pending */");
    const deps = {};
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
        throw new Error("Unexpected dynamic import in test bundle: " + source.slice(0, 100));
      }
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.Identifier && node.expression.text === "require" && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
        const spec = node.arguments[0].text;
        if (!(spec in deps)) {
          let resolved = resolveFile(spec, file);
          if (!resolved) resolved = req.resolve(spec, { paths: [path.dirname(file)] });
          deps[spec] = add(resolved);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(ast);
    modules.set(id, JSON.stringify(id) + ":function(require0,module,exports,__dirname,__filename){const deps=" + JSON.stringify(deps) + ";const require=(s)=>require0(deps[s]);" + source + "\n}");
    return id;
  }
  const first = add(entry);
  return "var process={env:{NODE_ENV:'production'}};\nconst defs={" + [...modules.values()].join(",\n") + "};\n" +
    "const loaded={};function load(id){if(loaded[id])return loaded[id].exports;const m={exports:{}};loaded[id]=m;defs[id](load,m,m.exports,'','');return m.exports;}load(" + JSON.stringify(first) + ");";
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("Watch button survives panel remount, app remount and reload, and alerts while the panel is closed", async (t) => {
  const chrome = findChrome();
  if (!chrome) {
    t.skip("Chrome or Edge not found; set CHROME_PATH to run the browser component test");
    return;
  }
  const js = bundle();
  const server = http.createServer((request, response) => {
    if (request.url === "/app.js") {
      response.writeHead(200, { "content-type": "application/javascript" });
      response.end(js);
    } else {
      response.writeHead(200, { "content-type": "text/html" });
      response.end('<!doctype html><div id="root"></div><script>window.testSnapshot={updatedAt:new Date().toISOString(),degraded:false,banks:[{id:"sbi",status:"unknown",total:0,counts:{failed:0,pending:0,slow:0},spark:[]}],apps:[],recent:[]};window.notifications=[];window.Notification=class extends EventTarget{static permission="granted";constructor(title){window.notifications.push(title)}static requestPermission(){return Promise.resolve("granted")}};<\/script><script src="/app.js"><\/script>');
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "upidown-test-"));
  const args = ["--headless=new", "--disable-gpu", "--remote-debugging-port=0", "--user-data-dir=" + profile, "--no-first-run", "about:blank"];
  if (process.getuid?.() === 0) args.unshift("--no-sandbox");
  const child = spawn(chrome, args, { stdio: "ignore" });
  let ws;
  try {
    let port;
    for (let i = 0; i < 100 && !port; i++) {
      await sleep(100);
      try { port = Number(fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]); } catch {}
    }
    assert.ok(port, "Chrome did not start");
    const targets = await (await fetch("http://127.0.0.1:" + port + "/json")).json();
    ws = new WebSocket(targets.find((x) => x.type === "page").webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let seq = 0;
    const pending = new Map();
    ws.onmessage = (e) => {
      const msg = JSON.parse(String(e.data));
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    };
    const send = (method, params = {}) => new Promise((r) => {
      const id = ++seq;
      pending.set(id, r);
      ws.send(JSON.stringify({ id, method, params }));
    });
    const run = async (expression) => {
      const res = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (res.error) throw new Error(JSON.stringify(res.error));
      if (res.result.exceptionDetails) throw new Error(JSON.stringify(res.result.exceptionDetails));
      return res.result.result.value;
    };
    const url = "http://127.0.0.1:" + server.address().port + "/";
    const open = async () => {
      await send("Page.navigate", { url });
      for (let i = 0; i < 100; i++) {
        await sleep(100);
        try { if (await run("!!window.t && document.readyState === 'complete'")) break; } catch {}
      }
      await run("window.t.mount()");
      await sleep(100);
    };
    const state = () => run("document.querySelector('button')?.getAttribute('aria-pressed') ?? null");
    const click = async () => { await run("document.querySelector('button').click()"); await sleep(100); };

    await open();
    assert.equal(await state(), "false");
    await click();
    assert.equal(await state(), "true");
    assert.equal(await run("document.querySelector('button').textContent"), "Watching");

    await run("window.t.panel(false)");
    assert.equal(await state(), null);
    await run("window.t.panel(true)");
    await sleep(100);
    assert.equal(await state(), "true");

    await run("window.t.remountApp()");
    await sleep(100);
    assert.equal(await state(), "true");

    await open();
    assert.equal(await state(), "true");

    await click();
    assert.equal(await state(), "false");
    await run("window.t.panel(false)");
    await run("window.t.panel(true)");
    await sleep(100);
    assert.equal(await state(), "false");
    await open();
    assert.equal(await state(), "false");

    await click();
    await run("window.t.panel(false)");
    await run("window.setTestSnapshot({...window.testSnapshot,banks:[{...window.testSnapshot.banks[0],status:'down'}]})");
    await sleep(150);
    assert.deepEqual(await run("window.notifications"), ["SBI UPI looks down"]);
    await run("window.t.panel(true)");
    await sleep(100);
    assert.equal(await state(), "false");
  } finally {
    try { ws?.close(); } catch {}
    const exited = new Promise((r) => child.once("exit", r));
    child.kill();
    await Promise.race([exited, sleep(2000)]);
    server.close();
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  }
});
