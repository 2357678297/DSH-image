// dsh-plugin-velapi-image-go —— 材质（Solid / Soft / Glass）预览生成器
//
// 用 client.js 里真实的组件和样式，加上主题系统写的那套 --vig-theme-* 变量，
// 渲染成独立 HTML，再用本机 Chrome 截图。产物落在 docs/preview/theme/。
//
//   node tools/theme-preview.mjs [--out DIR] [--no-shot]
//
// 画面：
//   theme-glass.html        主题页：材质三档 + 液态玻璃预设（浅色）
//   chat-glass.html         对话生图：玻璃功能层（浅色）
//   chat-glass-dark.html    对话生图：深色派生（同一份色板）
//   dock-glass.html         右侧窄栏 440px（浅色）
//   ps-glass.html           图片处理：浮在画布上的功能条（浅色）
//   chat-solid.html         对照组：同一画面、实色材质

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { React, renderToStaticMarkup } from "./bundle.mjs";
import { loadClientBundle } from "./bundle.mjs";
import { narrowMarkup, psMarkup, wideMarkup } from "./markup.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(flag("--out", path.join(HERE, "..", "docs", "preview", "theme")));
const SHOT = !args.includes("--no-shot");
const CHROME = process.env.VIG_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";

const { module } = loadClientBundle();
const ui = module.__internals;
if (!ui) throw new Error("client.js 没有导出 __internals");

/** 液态玻璃预设的色板（与 client.js 里 GLASS_THEME_PRESET 保持一致）。 */
const GLASS_TOKENS = {
  accent: "#0b0b0c", accentSoft: "#ece7da", accentLine: "#d7d0bd",
  surface: "#fbf9f4", surfaceSoft: "#f5f1e7", surfaceSunken: "#ebe5d6",
  line: "#e2dbca", text: "#0b0b0c", textMuted: "#564f45", textFaint: "#776f63"
};

/** 深色派生（与 client.js 的 themeDarkValue 同一套配方）。 */
const DARK_MIX = {
  surface: "color-mix(in srgb, %s 16%, #101012)",
  surfaceSoft: "color-mix(in srgb, %s 20%, #101012)",
  surfaceSunken: "color-mix(in srgb, %s 24%, #101012)",
  accentSoft: "color-mix(in srgb, %s 22%, #101012)",
  accentLine: "color-mix(in srgb, %s 44%, #101012)",
  line: "color-mix(in srgb, %s 34%, #101012)",
  text: "color-mix(in srgb, %s 12%, #ffffff)",
  textMuted: "color-mix(in srgb, %s 26%, #ffffff)",
  textFaint: "color-mix(in srgb, %s 40%, #ffffff)"
};

const THEME_VARS = Object.entries(GLASS_TOKENS)
  .flatMap(([key, value]) => {
    const dark = DARK_MIX[key] ? DARK_MIX[key].replace("%s", value) : value;
    return [`--vig-theme-${key}:${value}`, `--vig-theme-${key}-dark:${dark}`];
  })
  .concat([
    "--vig-theme-radius:22px",
    "--vig-theme-radius-sm:14px",
    "--vig-theme-gap:12px",
    "--vig-theme-font-size:13px",
    "--vig-theme-line-height:1.6"
  ])
  .join(";");

/** 宿主页面的底：玻璃要有个能采样、且有变化的环境，不能给一块死白。 */
const HOST_LIGHT = [
  "radial-gradient(60% 70% at 12% 0%, #ffe6cf 0%, transparent 58%)",
  "radial-gradient(55% 60% at 92% 6%, #dbe6ff 0%, transparent 60%)",
  "radial-gradient(70% 70% at 50% 108%, #e7f6ea 0%, transparent 62%)",
  "linear-gradient(180deg, #eef0f4, #e6e8ee)"
].join(",");
const HOST_DARK = [
  "radial-gradient(60% 70% at 12% 0%, #2a1b17 0%, transparent 58%)",
  "radial-gradient(55% 60% at 92% 6%, #141b2e 0%, transparent 60%)",
  "radial-gradient(70% 70% at 50% 108%, #10201a 0%, transparent 62%)",
  "linear-gradient(180deg, #0d0f13, #090a0d)"
].join(",");

function page({ title, inner, width, height = 860, compact = false, material = "glass", dark = false }) {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${title}</title>
<style>
  html,body{margin:0;padding:0;background:${dark ? HOST_DARK : HOST_LIGHT};background-attachment:fixed;font-family:"Segoe UI","Microsoft YaHei",system-ui,sans-serif;color:${dark ? "#f4f4f2" : "#1b1f27"}}
  .frame{width:${width}px;min-height:${height}px;padding:${compact ? 10 : 16}px;box-sizing:border-box;display:flex}
  .frame>.vig-root{flex:1;min-height:0}
</style>
<style>${ui.CSS}</style>
</head>
<body${dark ? " data-ds-dark-theme" : ""}><div class="frame"><div class="vig-root" data-compact="${compact ? "1" : "0"}" data-vig-material="${material}" style="${THEME_VARS}">${inner}</div></div></body></html>`;
}

const noop = () => {};
const themeState = {
  theme: {
    mode: "auto", density: "cozy", material: "glass",
    tokens: GLASS_TOKENS,
    shape: { radius: 22, radiusSm: 14, gap: 12 },
    typography: { fontSize: 13, lineHeight: 1.6, monoFont: "" },
    custom: {}
  },
  themeDraft: null,
  themeJson: "",
  themeCustomKey: "",
  themeCustomValue: ""
};
const themeActions = {
  setThemeDraft: noop, saveTheme: noop, resetTheme: noop, exportTheme: noop, importTheme: noop,
  setThemeJson: noop, setThemeCustomKey: noop, setThemeCustomValue: noop, addThemeCustom: noop
};

const themeMarkup = renderToStaticMarkup(React.createElement(ui.ThemeView, { state: themeState, actions: themeActions }));

const targets = [
  { name: "theme-glass", title: "主题 · 材质（液态玻璃）", inner: themeMarkup, width: 1040, height: 1080, material: "glass" },
  { name: "chat-glass", title: "对话生图 · 液态玻璃（浅色）", inner: wideMarkup(ui, "chat", true), width: 1280, height: 900, material: "glass" },
  { name: "chat-glass-dark", title: "对话生图 · 液态玻璃（深色派生）", inner: wideMarkup(ui, "chat", true), width: 1280, height: 900, material: "glass", dark: true },
  { name: "dock-glass", title: "右侧窄栏 440px · 液态玻璃", inner: narrowMarkup(ui, "chat"), width: 440, height: 1500, compact: true, material: "glass" },
  { name: "ps-glass", title: "图片处理 · 玻璃功能条", inner: psMarkup(ui, { tool: "select", selection: { x: 40, y: 52, w: 150, h: 112 } }), width: 940, height: 640, material: "glass" },
  { name: "chat-solid", title: "对话生图 · 实色（对照）", inner: wideMarkup(ui, "chat", true), width: 1280, height: 900, material: "solid" }
];

mkdirSync(OUT, { recursive: true });

for (const target of targets) {
  const html = page(target);
  const file = path.join(OUT, `${target.name}.html`);
  writeFileSync(file, html, "utf8");
  console.log(`  html  ${target.name}.html`);
  if (!SHOT) continue;
  if (!existsSync(CHROME)) {
    console.log(`  chrome 未找到，跳过截图：${CHROME}`);
    continue;
  }
  const png = path.join(OUT, `${target.name}.png`);
  execFileSync(
    CHROME,
    [
      "--headless=new",
      "--hide-scrollbars",
      "--enable-unsafe-swiftshader",
      "--force-device-scale-factor=2",
      `--window-size=${target.width},${target.height}`,
      `--screenshot=${png}`,
      `file:///${file.replace(/\\/g, "/")}`
    ],
    { stdio: "ignore" }
  );
  console.log(`  png   ${target.name}.png`);
}

console.log(`\n产物目录：${OUT}`);
