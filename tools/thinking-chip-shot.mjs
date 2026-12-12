// 渲染一张「思考辅助短标签」的真图，用来肉眼确认布局（不属于测试集）。
//
//   node tools/thinking-chip-shot.mjs [out.png]
//
// 做法与 test/client.test.mjs 一致：在 vm 里跑 client.js 拿到真组件，
// 用真的 React 把 ChatView 渲成 HTML，再套上 bundle 里的真 CSS，最后交给本机 Chrome 截图。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import path from "node:path";
import vm from "node:vm";

const REACT_ROOT = process.env.VIG_REACT_ROOT || "G:/Gg-gank/frontend/deeix-chat/frontend/node_modules";
const nodeRequire = createRequire(path.join(REACT_ROOT, "anchor.cjs"));
const React = nodeRequire("react");
const { renderToStaticMarkup } = nodeRequire("react-dom/server");
const CHROME = process.env.VIG_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";

const SOURCE = readFileSync(new URL("../client.js", import.meta.url), "utf8");

function boot() {
  let mod = null;
  const sandbox = {
    console,
    setTimeout, clearTimeout, clearInterval, URL, URLSearchParams, TextEncoder, TextDecoder,
    document: { createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, classList: { add() {}, remove() {} } }), head: { appendChild() {} }, querySelector: () => null, querySelectorAll: () => [], documentElement: { style: {} }, addEventListener() {} },
    navigator: { clipboard: { writeText: async () => {} }, language: "zh-CN" },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async () => ({ ok: true, json: async () => ({}) }),
    location: { search: "" },
    window: null,
    __ModuleLoader__: {
      load(entry) {
        mod = entry.factory((name) => {
          if (name === "react") return React;
          throw new Error("未知模块：" + name);
        });
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SOURCE, sandbox);
  return mod;
}

const mod = boot();
const ui = mod.__internals;
const noop = new Proxy({}, { get: () => () => {} });

const html = renderToStaticMarkup(
  React.createElement(ui.ChatView, {
    state: {
      config: { defaultModel: "gpt-image-2.5-c", defaultSize: "2048x1152", defaultQuality: "LOW", defaultCount: 1, defaultEndpoint: "images_generations" },
      providers: [], notes: [], protocols: [], jobs: [], pending: 0,
      draft: "保留参考图主体并加强侧光", reference: null, references: [],
      editMode: false, generating: false, pickOpen: false, ready: true,
      thinkingEnabled: true, thinkingAvailable: true,
      thinkingModel: "gemini-3.8-flash", thinkingProviderName: "GPT"
    },
    actions: noop
  })
);

const out = process.argv[2] || "G:/vig-pose-preview/thinking-chip.png";
const page = path.join(path.dirname(out), "thinking-chip.html");
mkdirSync(path.dirname(page), { recursive: true });
writeFileSync(
  page,
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<style>${ui.CSS}</style>
<style>html,body{margin:0;background:#fff} .vig-root{width:640px;height:420px;display:flex;flex-direction:column}</style>
</head><body><div class="vig-root" data-vig-root="1">${html}</div></body></html>`,
  "utf8"
);
execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--window-size=680,460", `--screenshot=${out}`, "--virtual-time-budget=3000", `file:///${page.replace(/\\/g, "/")}`], { stdio: "inherit" });
console.log(`截图: ${out}`);
