import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import WebSocket from "ws";

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter(Boolean);
  const hit = candidates.find((p) => fs.existsSync(p));
  if (!hit) throw new Error("未找到 Chrome / Edge 浏览器，请设置环境变量 CHROME_PATH。");
  return hit;
}

function parseArgs() {
  const args = process.argv.slice(2);
  let projectDir = process.cwd();
  let outPath = null;
  let width = 1080;
  let height = 1440;
  let bg = null;
  let style = null;
  let line1 = null;
  let line2 = null;
  let line3 = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--project" && args[i + 1]) projectDir = path.resolve(args[++i]);
    else if (args[i] === "--out" && args[i + 1]) outPath = path.resolve(args[++i]);
    else if (args[i] === "--width" && args[i + 1]) width = Number(args[++i]);
    else if (args[i] === "--height" && args[i + 1]) height = Number(args[++i]);
    else if (args[i] === "--bg" && args[i + 1]) bg = args[++i];
    else if (args[i] === "--style" && args[i + 1]) style = args[++i];
    else if (args[i] === "--line1" && args[i + 1]) line1 = args[++i];
    else if (args[i] === "--line2" && args[i + 1]) line2 = args[++i];
    else if (args[i] === "--line3" && args[i + 1]) line3 = args[++i];
  }
  return { projectDir, outPath, width, height, bg, style, line1, line2, line3 };
}

function esc(v) {
  return String(v == null ? "" : v).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
}

const COVER_THEMES = {
  "ivory-editorial": {
    bg: "#f5f6f8",
    veil: "linear-gradient(180deg, rgba(245,246,248,0.88) 0%, rgba(245,246,248,0.45) 52%, rgba(235,240,247,0.94) 100%)",
    border: "rgba(15,23,42,0.14)",
    pillBg: "rgba(37,99,235,0.10)",
    pillBorder: "rgba(37,99,235,0.36)",
    pillColor: "#1d4ed8",
    l1: "#0f172a",
    l2: "#1d4ed8",
    l3: "#dc2626",
    statBg: "rgba(255,255,255,0.95)",
    statColor: "#1d4ed8",
    statBorder: "rgba(37,99,235,0.34)",
    slateColor: "#0f766e",
    slateBorder: "rgba(15,118,110,0.34)",
  },
  "cyber-cyan": {
    bg: "#07111c",
    veil: "linear-gradient(180deg, rgba(7,17,28,0.86) 0%, rgba(7,17,28,0.28) 52%, rgba(5,12,21,0.94) 100%)",
    border: "rgba(56,189,248,0.42)",
    pillBg: "rgba(56,189,248,0.14)",
    pillBorder: "rgba(56,189,248,0.55)",
    pillColor: "#67e8f9",
    l1: "#f0f9ff",
    l2: "#67e8f9",
    l3: "#34d399",
    statBg: "rgba(11,23,38,0.92)",
    statColor: "#67e8f9",
    statBorder: "rgba(56,189,248,0.48)",
    slateColor: "#34d399",
    slateBorder: "rgba(52,211,153,0.45)",
  },
  "blueprint-amber": {
    bg: "#1e1911",
    veil: "linear-gradient(180deg, rgba(30,25,17,0.86) 0%, rgba(30,25,17,0.26) 52%, rgba(21,17,11,0.94) 100%)",
    border: "rgba(234,179,8,0.42)",
    pillBg: "rgba(234,179,8,0.16)",
    pillBorder: "rgba(234,179,8,0.55)",
    pillColor: "#fde047",
    l1: "#fefce8",
    l2: "#fde047",
    l3: "#93c5fd",
    statBg: "rgba(38,32,21,0.92)",
    statColor: "#fde047",
    statBorder: "rgba(234,179,8,0.48)",
    slateColor: "#93c5fd",
    slateBorder: "rgba(96,165,250,0.45)",
  },
  "crimson-finance": {
    bg: "#101218",
    veil: "linear-gradient(180deg, rgba(16,18,24,0.86) 0%, rgba(127,29,29,0.20) 52%, rgba(9,11,16,0.94) 100%)",
    border: "rgba(244,63,94,0.45)",
    pillBg: "rgba(244,63,94,0.16)",
    pillBorder: "rgba(244,63,94,0.55)",
    pillColor: "#fda4af",
    l1: "#f8fafc",
    l2: "#fda4af",
    l3: "#ef4444",
    statBg: "rgba(20,23,32,0.94)",
    statColor: "#fda4af",
    statBorder: "rgba(244,63,94,0.50)",
    slateColor: "#cbd5e1",
    slateBorder: "rgba(148,163,184,0.45)",
  },
  "warm-daylight": {
    bg: "#f6f1e7",
    veil: "linear-gradient(180deg, rgba(246,241,231,0.88) 0%, rgba(254,215,170,0.25) 52%, rgba(235,225,207,0.95) 100%)",
    border: "rgba(120,80,40,0.18)",
    pillBg: "rgba(217,93,57,0.12)",
    pillBorder: "rgba(217,93,57,0.40)",
    pillColor: "#c2410c",
    l1: "#231912",
    l2: "#c2410c",
    l3: "#0f766e",
    statBg: "rgba(255,252,245,0.94)",
    statColor: "#c2410c",
    statBorder: "rgba(217,93,57,0.35)",
    slateColor: "#0f766e",
    slateBorder: "rgba(15,118,110,0.32)",
  },
  "dark-gold": {
    bg: "#07090d",
    veil: "linear-gradient(180deg, rgba(7,9,13,0.88) 0%, rgba(7,9,13,0.22) 52%, rgba(7,9,13,0.92) 100%)",
    border: "rgba(240,196,101,0.45)",
    pillBg: "rgba(240,196,101,0.16)",
    pillBorder: "rgba(240,196,101,0.65)",
    pillColor: "#ffe18c",
    l1: "#ffffff",
    l2: "#ffe18c",
    l3: "#ff6b6b",
    statBg: "rgba(12,15,22,0.92)",
    statColor: "#ffe18c",
    statBorder: "rgba(240,196,101,0.55)",
    slateColor: "#b7d2ff",
    slateBorder: "rgba(124,163,220,0.55)",
  },
};

function buildHtml(cover, opening, width, height, bgUrl, themeName) {
  const pal = COVER_THEMES[themeName] || COVER_THEMES["ivory-editorial"];
  const topPill = cover.topPill || opening.badgeTop || "AI 实战 · 自动剪辑流程";
  const k1 = cover.line1 || "一条命令让多 Agent";
  const k2 = cover.line2 || "自动拆脚本、配音、出片";
  const k3 = cover.line3 || "开源工作流上手实测";
  const statLeft = cover.statLeft || "Chrome CDP + GSAP";
  const statRight = cover.statRight || "1080×1920 竖屏成片";
  const bgCss = bgUrl
    ? `background-image: url('${esc(bgUrl)}'); background-size: cover; background-position: center; opacity: 0.58;`
    : `background: radial-gradient(circle at 75% 22%, ${pal.pillBg}, transparent 45%), radial-gradient(circle at 20% 72%, ${pal.statBg}, transparent 50%);`;

  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<style>
@font-face { font-family: "StudioCJK"; src: local("Microsoft YaHei"), local("PingFang SC"), local("SimHei"); font-weight: 100 900; }
* { box-sizing: border-box; }
html, body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; background: ${pal.bg}; font-family: "StudioCJK", "Microsoft YaHei", sans-serif; color: ${pal.l1}; }
.wrap { position: relative; width: 100%; height: 100%; padding: 78px 68px; display: flex; flex-direction: column; justify-content: space-between; }
.bg { position: absolute; inset: 0; ${bgCss} }
.vignette { position: absolute; inset: 0; background: ${pal.veil}; }
.accent-bar { position: absolute; left: 0; top: 0; right: 0; height: 12px; background: ${pal.l2}; z-index: 3; }
.border-box { position: absolute; inset: 28px; border: 2px solid ${pal.border}; border-radius: 26px; pointer-events: none; }
.z { position: relative; z-index: 4; }
.pill { display: inline-flex; padding: 12px 26px; border-radius: 999px; background: ${pal.pillBg}; border: 1.5px solid ${pal.pillBorder}; color: ${pal.pillColor}; font-size: 28px; font-weight: 900; }
.title-block { margin-top: 38px; }
.l1 { font-size: 76px; font-weight: 900; line-height: 1.15; color: ${pal.l1}; }
.l2 { margin-top: 22px; font-size: 82px; font-weight: 900; line-height: 1.15; color: ${pal.l2}; }
.l3 { margin-top: 14px; font-size: 82px; font-weight: 900; line-height: 1.15; color: ${pal.l3}; }
.emblem { display: flex; align-items: center; justify-content: center; margin: 16px 0; }
.emblem-card { width: 100%; border-radius: 26px; padding: 30px 32px; background: ${pal.statBg}; border: 1.5px solid ${pal.statBorder}; display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.emblem-meta { display: flex; flex-direction: column; gap: 8px; }
.emblem-kicker { font-size: 22px; font-weight: 800; letter-spacing: 0.14em; color: ${pal.slateColor}; text-transform: uppercase; }
.emblem-title { font-size: 36px; font-weight: 900; color: ${pal.l1}; }
.emblem-sub { font-size: 24px; color: ${pal.pillColor}; font-weight: 700; }
.stats { display: flex; gap: 20px; }
.stat { flex: 1; padding: 24px 26px; border-radius: 18px; background: ${pal.statBg}; border: 1.5px solid ${pal.statBorder}; font-size: 30px; font-weight: 900; color: ${pal.statColor}; text-align: center; }
.stat.slate { border-color: ${pal.slateBorder}; color: ${pal.slateColor}; }
</style></head>
<body>
  <div class="wrap">
    <div class="bg"></div><div class="vignette"></div><div class="accent-bar"></div><div class="border-box"></div>
    <div class="z">
      <div class="pill">${esc(topPill)}</div>
      <div class="title-block"><div class="l1">${esc(k1)}</div><div class="l2">${esc(k2)}</div><div class="l3">${esc(k3)}</div></div>
    </div>
    ${
      bgUrl
        ? ""
        : `<div class="z emblem"><div class="emblem-card"><div class="emblem-meta"><div class="emblem-kicker">MULTI-AGENT · ${esc(themeName.toUpperCase())}</div><div class="emblem-title">编剧 / 视觉 / 剪辑协同渲染</div><div class="emblem-sub">多主题换肤 · 无框排版 · 无损成片</div></div><svg width="128" height="128" viewBox="0 0 128 128" fill="none"><circle cx="64" cy="64" r="54" stroke="${pal.pillBorder}" stroke-width="2" stroke-dasharray="8 6"/><circle cx="64" cy="24" r="14" fill="${pal.pillBg}" stroke="${pal.pillColor}" stroke-width="2.5"/><circle cx="28" cy="92" r="14" fill="${pal.statBg}" stroke="${pal.slateColor}" stroke-width="2.5"/><circle cx="100" cy="92" r="14" fill="${pal.pillBg}" stroke="${pal.l3}" stroke-width="2.5"/><line x1="57" y1="37" x2="35" y2="79" stroke="${pal.pillColor}" stroke-width="2.5"/><line x1="71" y1="37" x2="93" y2="79" stroke="${pal.l3}" stroke-width="2.5"/><line x1="42" y1="92" x2="86" y2="92" stroke="${pal.slateColor}" stroke-width="2.5"/></svg></div></div>`
    }
    <div class="z stats"><div class="stat slate">${esc(statLeft)}</div><div class="stat">${esc(statRight)}</div></div>
  </div>
</body></html>`;
}

async function main() {
  const opts = parseArgs();
  const storyPath = path.join(opts.projectDir, "story.json");
  const story = fs.existsSync(storyPath) ? JSON.parse(fs.readFileSync(storyPath, "utf8")) : {};
  const cover = { ...(story.cover || {}) };
  if (opts.line1) cover.line1 = opts.line1;
  if (opts.line2) cover.line2 = opts.line2;
  if (opts.line3) cover.line3 = opts.line3;
  const rawStyle = opts.style || cover.style || story.theme || "ivory-editorial";
  const themeName = rawStyle === "auto" ? (story.theme || "ivory-editorial") : (rawStyle === "obsidian-gold" ? "dark-gold" : rawStyle);
  const rawBg = opts.bg || cover.bgImage;
  const bgUrl = rawBg ? (rawBg.startsWith("http") ? rawBg : pathToFileURL(path.resolve(opts.projectDir, rawBg)).href) : null;

  const staged = path.join(opts.projectDir, "_staged_cover.html");
  fs.mkdirSync(opts.projectDir, { recursive: true });
  fs.writeFileSync(staged, buildHtml(cover, story.segments?.[0]?.data || {}, opts.width, opts.height, bgUrl, themeName), "utf8");
  const targetOut = opts.outPath || path.join(opts.projectDir, "封面_3比4.png");

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cdp-cover-"));
  const proc = spawn(findChrome(), ["--headless=new", "--remote-debugging-port=9245", `--user-data-dir=${userDataDir}`, "--no-sandbox", "--disable-gpu", `--window-size=${opts.width},${opts.height}`, "about:blank"], { stdio: "ignore" });
  let wsUrl = null;
  for (let i = 0; i < 40; i++) {
    try {
      const arr = await (await fetch("http://127.0.0.1:9245/json/list")).json();
      wsUrl = arr.find((x) => x.type === "page")?.webSocketDebuggerUrl;
      if (wsUrl) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!wsUrl) throw new Error("Chrome CDP timeout for cover");

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.once("open", res); ws.once("error", rej); });
  let id = 1;
  const send = (method, params = {}) => new Promise((res, rej) => {
    const cid = id++;
    const handler = (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.id === cid) { ws.off("message", handler); m.error ? rej(m.error) : res(m.result); }
    };
    ws.on("message", handler);
    ws.send(JSON.stringify({ id: cid, method, params }));
  });
  try {
    await send("Page.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: opts.width, height: opts.height, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: pathToFileURL(staged).href });
    await new Promise((r) => setTimeout(r, 600));
    const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(targetOut, Buffer.from(shot.data, "base64"));
    console.log("Cover generated:", targetOut);
  } finally {
    try { ws.close(); } catch {}
    try { proc.kill(); } catch {}
    await new Promise((r) => setTimeout(r, 200));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
