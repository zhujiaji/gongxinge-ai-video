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
  let line1 = null;
  let line2 = null;
  let line3 = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--project" && args[i + 1]) projectDir = path.resolve(args[++i]);
    else if (args[i] === "--out" && args[i + 1]) outPath = path.resolve(args[++i]);
    else if (args[i] === "--width" && args[i + 1]) width = Number(args[++i]);
    else if (args[i] === "--height" && args[i + 1]) height = Number(args[++i]);
    else if (args[i] === "--bg" && args[i + 1]) bg = args[++i];
    else if (args[i] === "--line1" && args[i + 1]) line1 = args[++i];
    else if (args[i] === "--line2" && args[i + 1]) line2 = args[++i];
    else if (args[i] === "--line3" && args[i + 1]) line3 = args[++i];
  }
  return { projectDir, outPath, width, height, bg, line1, line2, line3 };
}

function esc(v) {
  return String(v == null ? "" : v).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
}

function buildHtml(cover, opening, width, height, bgUrl) {
  const topPill = cover.topPill || opening.badgeTop || "AI 实战 · 自动剪辑流程";
  const k1 = cover.line1 || "一条命令让多 Agent";
  const k2 = cover.line2 || "自动拆脚本、配音、出片";
  const k3 = cover.line3 || "开源工作流上手实测";
  const statLeft = cover.statLeft || "Chrome CDP + GSAP";
  const statRight = cover.statRight || "1080×1920 竖屏成片";
  const bgCss = bgUrl
    ? `background-image: url('${esc(bgUrl)}'); background-size: cover; background-position: center; opacity: 0.58;`
    : `background: radial-gradient(circle at 75% 22%, rgba(240,196,101,0.22), transparent 45%), radial-gradient(circle at 20% 72%, rgba(124,163,220,0.2), transparent 50%);`;

  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<style>
@font-face { font-family: "StudioCJK"; src: local("Microsoft YaHei"), local("PingFang SC"), local("SimHei"); font-weight: 100 900; }
* { box-sizing: border-box; }
html, body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; background: #07090d; font-family: "StudioCJK", "Microsoft YaHei", sans-serif; color: #fff; }
.wrap { position: relative; width: 100%; height: 100%; padding: 78px 68px; display: flex; flex-direction: column; justify-content: space-between; }
.bg { position: absolute; inset: 0; ${bgCss} }
.vignette { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(7,9,13,0.88) 0%, rgba(7,9,13,0.22) 52%, rgba(7,9,13,0.92) 100%); }
.border-box { position: absolute; inset: 28px; border: 2px solid rgba(240,196,101,0.45); border-radius: 26px; pointer-events: none; }
.z { position: relative; z-index: 4; }
.pill { display: inline-flex; padding: 12px 26px; border-radius: 999px; background: rgba(240,196,101,0.16); border: 1.5px solid rgba(240,196,101,0.65); color: #ffe18c; font-size: 28px; font-weight: 900; }
.title-block { margin-top: 38px; }
.l1 { font-size: 76px; font-weight: 900; line-height: 1.15; color: #ffffff; }
.l2 { margin-top: 22px; font-size: 82px; font-weight: 900; line-height: 1.15; color: #ffe18c; }
.l3 { margin-top: 14px; font-size: 82px; font-weight: 900; line-height: 1.15; color: #ff6b6b; }
.emblem { display: flex; align-items: center; justify-content: center; margin: 16px 0; }
.emblem-card { width: 100%; border-radius: 26px; padding: 30px 32px; background: linear-gradient(135deg, rgba(240,196,101,0.12), rgba(16,21,32,0.92)); border: 1.5px solid rgba(240,196,101,0.42); display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.emblem-meta { display: flex; flex-direction: column; gap: 8px; }
.emblem-kicker { font-size: 22px; font-weight: 800; letter-spacing: 0.14em; color: #9fc0ff; text-transform: uppercase; }
.emblem-title { font-size: 36px; font-weight: 900; color: #ffe18c; }
.emblem-sub { font-size: 24px; color: #b7c2d6; }
.stats { display: flex; gap: 20px; }
.stat { flex: 1; padding: 24px 26px; border-radius: 18px; background: rgba(12,15,22,0.92); border: 1.5px solid rgba(240,196,101,0.55); font-size: 30px; font-weight: 900; color: #ffe18c; text-align: center; }
.stat.slate { border-color: rgba(124,163,220,0.55); color: #b7d2ff; }
</style></head>
<body>
  <div class="wrap">
    <div class="bg"></div><div class="vignette"></div><div class="border-box"></div>
    <div class="z">
      <div class="pill">${esc(topPill)}</div>
      <div class="title-block"><div class="l1">${esc(k1)}</div><div class="l2">${esc(k2)}</div><div class="l3">${esc(k3)}</div></div>
    </div>
    ${
      bgUrl
        ? ""
        : `<div class="z emblem"><div class="emblem-card"><div class="emblem-meta"><div class="emblem-kicker">MULTI-AGENT VIDEO PIPELINE</div><div class="emblem-title">编剧 / 视觉 / 剪辑协同渲染</div><div class="emblem-sub">JSON 脚本 → 逐帧网页 → 无损成片</div></div><svg width="128" height="128" viewBox="0 0 128 128" fill="none"><circle cx="64" cy="64" r="54" stroke="#f0c465" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="8 6"/><circle cx="64" cy="24" r="14" fill="#ffe18c" fill-opacity="0.2" stroke="#ffe18c" stroke-width="2.5"/><circle cx="28" cy="92" r="14" fill="#7ca3dc" fill-opacity="0.22" stroke="#9fc0ff" stroke-width="2.5"/><circle cx="100" cy="92" r="14" fill="#ff6b6b" fill-opacity="0.2" stroke="#ff9494" stroke-width="2.5"/><line x1="57" y1="37" x2="35" y2="79" stroke="#f0c465" stroke-width="2.5"/><line x1="71" y1="37" x2="93" y2="79" stroke="#f0c465" stroke-width="2.5"/><line x1="42" y1="92" x2="86" y2="92" stroke="#9fc0ff" stroke-width="2.5"/></svg></div></div>`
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
  const rawBg = opts.bg || cover.bgImage;
  const bgUrl = rawBg ? (rawBg.startsWith("http") ? rawBg : pathToFileURL(path.resolve(opts.projectDir, rawBg)).href) : null;

  const staged = path.join(opts.projectDir, "_staged_cover.html");
  fs.mkdirSync(opts.projectDir, { recursive: true });
  fs.writeFileSync(staged, buildHtml(cover, story.segments?.[0]?.data || {}, opts.width, opts.height, bgUrl), "utf8");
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
