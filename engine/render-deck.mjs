import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { pathToFileURL, fileURLToPath } from "node:url";
import { spawn, execFileSync, spawnSync } from "node:child_process";
import WebSocket from "ws";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LIB_ROOT = path.resolve(__dirname, "..");
const CATALOG = JSON.parse(fs.readFileSync(path.join(LIB_ROOT, "catalog.starter.json"), "utf8"));
const VALID_COMPONENTS = new Set(CATALOG.components.map((c) => c.id));
const VALID_THEMES = new Set([
  "ivory-editorial",
  "cyber-cyan",
  "blueprint-amber",
  "crimson-finance",
  "warm-daylight",
  "obsidian-gold",
]);

function resolveStoryTheme(story) {
  const raw = String(story.theme || "auto").trim();
  if (raw && raw !== "auto" && VALID_THEMES.has(raw)) return raw;
  const blob = [story.title || "", ...(Array.isArray(story.tags) ? story.tags : []), story.segments?.[0]?.data?.title || ""]
    .join(" ")
    .toLowerCase();
  if (/财报|ipo|股市|暴跌|破发|反转|危机|金融/.test(blob)) return "crimson-finance";
  if (/盘点|汇总|大事|榜单|合集|月报|一次看完|测评|对比/.test(blob)) return "ivory-editorial";
  if (/代码|编程|agent|codex|github|skill|部署|工作流|自动化|api|脚本|剪辑/.test(blob)) return "cyber-cyan";
  if (/电路|芯片|架构|原理|硬件|引擎|工程/.test(blob)) return "blueprint-amber";
  if (/日记|故事|经历|心得|副业|日常/.test(blob)) return "warm-daylight";
  const rotate = ["ivory-editorial", "cyber-cyan", "warm-daylight"];
  const hash = [...blob].reduce((s, ch) => s + ch.charCodeAt(0), 0);
  return rotate[hash % rotate.length];
}

function autoSurface(seg, idx, theme) {
  if (seg.surface && seg.surface !== "auto") return seg.surface;
  if (seg.component === "brand_card") return idx % 2 === 1 ? "clean" : "card";
  if (seg.component === "mechanism_flow") return idx % 2 === 0 ? "paper" : "clean";
  return theme === "ivory-editorial" || theme === "warm-daylight" ? "paper" : "card";
}

const FPS = 30;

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
  if (!hit) {
    throw new Error("未找到 Chrome / Edge 浏览器可执行文件，请设置环境变量 CHROME_PATH。");
  }
  return hit;
}

function parseArgs() {
  const args = process.argv.slice(2);
  let projectDir = process.cwd();
  let preview = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--project" && args[i + 1]) projectDir = path.resolve(args[++i]);
    else if (args[i] === "--preview") preview = true;
  }
  return { projectDir, preview };
}

function resolveMediaPath(rawPath, projectDir) {
  if (!rawPath) return null;
  if (path.isAbsolute(rawPath)) return rawPath;
  const candidates = [path.join(projectDir, rawPath), path.join(LIB_ROOT, rawPath)];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

function runStageGateChecks(story) {
  if (!Array.isArray(story.segments) || story.segments.length === 0) {
    throw new Error("[Stage Gate] story.json 必须包含非空 segments 数组。");
  }
  if (story.theme && story.theme !== "auto" && !VALID_THEMES.has(story.theme)) {
    throw new Error(`[Stage Gate] 未知主题 story.theme='${story.theme}'，可选：${[...VALID_THEMES].join(", ")}`);
  }
  const theme = resolveStoryTheme(story);
  let prevComp = null;
  story.segments.forEach((seg, idx) => {
    if (!VALID_COMPONENTS.has(seg.component)) {
      throw new Error(
        `[Stage Gate] 段 ${idx} (${seg.id}) 使用了未在入门组件库中注册的组件: ${seg.component}。完整 12+ 组件请见 https://gongxinge.pages.dev`
      );
    }
    if (prevComp === seg.component && !seg.allowRepeat) {
      throw new Error(`[Stage Gate] 段 ${idx} (${seg.id}) 连续重复使用 '${seg.component}'，请切换组件以保持视觉节奏。`);
    }
    prevComp = seg.component;
  });
  console.log(`[Stage Gate] 主题 '${theme}' 与组件节奏校验通过（共 ${story.segments.length} 段）。`);
  return theme;
}

function probeDuration(file) {
  return Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], {
      encoding: "utf8",
    }).trim()
  );
}

function detectTrimBounds(wavPath) {
  const dur = probeDuration(wavPath);
  const sp = spawnSync(
    "ffmpeg",
    ["-v", "info", "-i", wavPath, "-af", "highpass=f=85,silencedetect=noise=-38dB:d=0.10", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const stderr = (sp.stderr || "") + "\n" + (sp.stdout || "");
  let trimStart = 0;
  let trimEnd = dur;
  const starts = [];
  const ends = [];
  for (const line of stderr.split(/\r?\n/)) {
    const ms = line.match(/silence_start:\s*([0-9.]+)/);
    if (ms) starts.push(Number(ms[1]));
    const me = line.match(/silence_end:\s*([0-9.]+)/);
    if (me) ends.push(Number(me[1]));
  }
  if (starts.length > 0 && starts[0] < 0.18 && ends.length > 0) trimStart = Math.max(0, ends[0] - 0.04);
  const trailingOpen = starts.length > ends.length || (starts.length > 0 && ends[ends.length - 1] >= dur - 0.06);
  if (starts.length > 0 && trailingOpen && starts[starts.length - 1] > trimStart + 0.4) {
    trimEnd = Math.min(dur, starts[starts.length - 1] + 0.08);
  }
  if (trimEnd - trimStart < 0.4) {
    trimStart = 0;
    trimEnd = dur;
  }
  return { trimStart, trimEnd, rawDur: dur };
}

function getSpokenText(seg) {
  return Array.isArray(seg.captions) ? seg.captions.map((c) => c.spoken || c.text).join("") : (seg.spokenText || "");
}

async function fetchJson(url, opts = {}, retries = 3) {
  for (let i = 1; i <= retries; i++) {
    try {
      const r = await fetch(url, opts);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i === retries) throw e;
      await new Promise((res) => setTimeout(res, 1500 * i));
    }
  }
}

async function prepareAudio(story, projectDir, preview) {
  const voiceDir = path.join(projectDir, "配音");
  fs.mkdirSync(voiceDir, { recursive: true });
  const voiceboxBase = process.env.VOICEBOX_BASE || "http://127.0.0.1:17493";
  const voiceboxProfile = process.env.VOICEBOX_PROFILE || "";

  const pendingVb = [];
  story.segments.forEach((seg, i) => {
    const idxStr = String(i).padStart(2, "0");
    const fullText = getSpokenText(seg).trim();
    fs.writeFileSync(path.join(voiceDir, `${idxStr}_${seg.id}.txt`), fullText, "utf8");
    if (seg.presetWav) {
      const p = resolveMediaPath(seg.presetWav, projectDir);
      if (!fs.existsSync(p)) throw new Error(`缺少指定音频文件: ${p}`);
      seg._resolvedWav = p;
      return;
    }
    const wavPath = path.join(voiceDir, `${idxStr}_${seg.id}.wav`);
    if (fs.existsSync(wavPath)) {
      seg._resolvedWav = wavPath;
      return;
    }
    if (voiceboxProfile && fullText && !preview) {
      pendingVb.push({ seg, wavPath, text: fullText });
    }
  });

  if (pendingVb.length > 0) {
    for (const item of pendingVb) {
      const created = await fetchJson(`${voiceboxBase}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ profile_id: voiceboxProfile, text: item.text, language: "zh", engine: "qwen", model_size: "0.6B" }),
      });
      for (let t = 0; t < 180; t++) {
        const st = await fetchJson(`${voiceboxBase}/history/${created.id}`);
        if (st.status === "completed") {
          const res = await fetch(`${voiceboxBase}/audio/${created.id}`);
          fs.writeFileSync(item.wavPath, Buffer.from(await res.arrayBuffer()));
          item.seg._resolvedWav = item.wavPath;
          break;
        }
        if (st.status === "failed") throw new Error(`Voicebox 生成失败: ${created.id}`);
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }
}

function buildTimeline(story, projectDir) {
  const scheduled = [];
  let cursor = 0;
  const bgmPath = story.bgm === "none" ? null : resolveMediaPath(story.bgm || "assets/bgm_demo.wav", projectDir);
  const theme = resolveStoryTheme(story);
  const totalSteps = story.segments.length;

  story.segments.forEach((seg, idx) => {
    const lead = typeof seg.lead === "number" ? seg.lead : 0.12;
    const tail = typeof seg.tail === "number" ? seg.tail : 0.24;
    const hasWav = Boolean(seg._resolvedWav && fs.existsSync(seg._resolvedWav));
    let trimStart = 0;
    let trimEnd = 0;
    let speechDur = 0;
    if (hasWav) {
      const b = detectTrimBounds(seg._resolvedWav);
      trimStart = b.trimStart;
      trimEnd = b.trimEnd;
      speechDur = trimEnd - trimStart;
    } else {
      const chars = (seg.captions || []).reduce((a, c) => a + (c.spoken || c.text || "").length, 0);
      speechDur = seg.duration || seg.fallbackDur || Math.max(2.6, chars / 4.5);
      trimEnd = speechDur;
    }
    const frames = Math.ceil((lead + speechDur + tail) * FPS);
    const dur = frames / FPS;
    const rawCaps = seg.captions || [];
    const totalWeight = rawCaps.reduce((s, c) => s + Math.max(1, (c.text || "").length), 0) || 1;
    let capCursor = cursor + lead;
    const captions = rawCaps.map((c, ci) => {
      const w = Math.max(1, (c.text || "").length);
      const cDur = ci === rawCaps.length - 1 ? cursor + lead + speechDur - capCursor : (speechDur * w) / totalWeight;
      const item = { text: c.text, spoken: c.spoken, start: capCursor, end: capCursor + cDur };
      capCursor += cDur;
      return item;
    });
    const bgImage = seg.bgImage ? pathToFileURL(resolveMediaPath(seg.bgImage, projectDir)).href : null;
    const data = structuredClone(seg.data || {});
    if (data.portraitUrl && !data.portraitUrl.startsWith("http") && !data.portraitUrl.startsWith("file://")) {
      data.portraitUrl = pathToFileURL(resolveMediaPath(data.portraitUrl, projectDir)).href;
    }
    const frameDir = `渲染帧/seg_${String(idx).padStart(2, "0")}`;
    scheduled.push({
      id: seg.id,
      component: seg.component,
      sfx: seg.sfx || "none",
      wav: hasWav ? seg._resolvedWav : null,
      trimStart,
      trimEnd,
      voiceAt: hasWav ? cursor + lead : null,
      speechDur,
      from: cursor,
      dur,
      to: cursor + dur,
      frames,
      frameDir,
      framePattern: `${frameDir}/frame_%05d.jpg`,
      bgImage,
      surface: autoSurface(seg, idx, theme),
      stepIndex: idx + 1,
      totalSteps,
      progressTag: seg.progressTag || "",
      data,
      captions,
    });
    cursor += dur;
  });

  return {
    title: story.title,
    brand: story.brand || "AI 实战自动剪辑",
    theme,
    showProgress: story.showProgress !== false,
    bgm: bgmPath,
    totalDuration: cursor,
    totalFrames: Math.round(cursor * FPS),
    segments: scheduled,
  };
}

async function launchChromeCDP(port = 9243) {
  const chromePath = findChrome();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cdp-starter-"));
  const proc = spawn(chromePath, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${userDataDir}`, "--no-sandbox", "--disable-gpu", "--window-size=1080,1920", "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await res.json();
      const page = targets.find((x) => x.type === "page");
      if (page?.webSocketDebuggerUrl) return { proc, userDataDir, wsUrl: page.webSocketDebuggerUrl };
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill();
  throw new Error("Chrome CDP 启动超时。");
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
    this.ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
      } else if (msg.method && this.events.has(msg.method)) {
        for (const fn of this.events.get(msg.method)) fn(msg.params);
      }
    });
  }
  async open() { if (this.ws.readyState !== WebSocket.OPEN) await new Promise((res, rej) => { this.ws.once("open", res); this.ws.once("error", rej); }); }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  once(event) { return new Promise((resolve) => { if (!this.events.has(event)) this.events.set(event, []); this.events.get(event).push((p) => { this.events.set(event, []); resolve(p); }); }); }
  close() { this.ws.close(); }
}

async function evalJs(cdp, expr) {
  const res = await cdp.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error("Page eval error: " + JSON.stringify(res.exceptionDetails));
  return res.result?.value;
}

async function main() {
  const { projectDir, preview } = parseArgs();
  const story = JSON.parse(fs.readFileSync(path.join(projectDir, "story.json"), "utf8"));
  runStageGateChecks(story);
  await prepareAudio(story, projectDir, preview);

  const timeline = buildTimeline(story, projectDir);
  fs.writeFileSync(path.join(projectDir, "时间线.json"), JSON.stringify(timeline, null, 2), "utf8");

  let deckHtml = fs.readFileSync(path.join(__dirname, "deck.html"), "utf8");
  const gsapLocal = path.join(LIB_ROOT, "node_modules/gsap/dist/gsap.min.js");
  if (!fs.existsSync(gsapLocal)) throw new Error("缺少 gsap 依赖，请先在仓库根目录运行 npm install");
  deckHtml = deckHtml.replace("../node_modules/gsap/dist/gsap.min.js", pathToFileURL(gsapLocal).href);
  const stagedHtml = path.join(projectDir, "_staged_deck.html");
  fs.writeFileSync(stagedHtml, deckHtml, "utf8");

  const outDir = path.join(projectDir, preview ? "预览检查" : "渲染帧");
  fs.mkdirSync(outDir, { recursive: true });
  const { proc, userDataDir, wsUrl } = await launchChromeCDP(9243);
  const cdp = new CDPClient(wsUrl);
  try {
    await cdp.open();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });
    const loaded = cdp.once("Page.loadEventFired");
    await cdp.send("Page.navigate", { url: pathToFileURL(stagedHtml).href });
    await loaded;
    await evalJs(
      cdp,
      `document.fonts.ready.then(() => window.__initDeck(${JSON.stringify({
        theme: timeline.theme,
        brand: timeline.brand,
        showProgress: timeline.showProgress,
        segments: timeline.segments,
      })}))`
    );

    if (preview) {
      const stills = [];
      for (let i = 0; i < timeline.segments.length; i++) {
        const s = timeline.segments[i];
        const t = s.from + Math.min(s.dur - 0.1, s.dur * 0.78);
        const check = await evalJs(cdp, `(() => {
          const idx = window.__setDeckTime(${t});
          const sec = document.getElementById("sec-" + idx);
          const cards = Array.from(sec.querySelectorAll(".luxury-card, .brand-box, .hero-highlight"));
          const maxCardBottom = cards.reduce((m, el) => Math.max(m, el.getBoundingClientRect().bottom), 0);
          const cap = Array.from(document.querySelectorAll(".voice-caption")).find(el => el.style.display === "block");
          const capTop = cap ? cap.getBoundingClientRect().top : 1920;
          return { id: "${s.id}", maxCardBottom, capTop };
        })()`);
        if (check.maxCardBottom > check.capTop - 8) throw new Error(`[Stage Gate Layout Fail] ${check.id} 卡片遮挡字幕`);
        const shot = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 90, fromSurface: true });
        const jp = path.join(outDir, `preview_${String(i).padStart(2, "0")}_${s.id}.jpg`);
        fs.writeFileSync(jp, Buffer.from(shot.data, "base64"));
        stills.push(jp);
      }
      const cols = Math.min(4, stills.length);
      const inputs = stills.flatMap((p) => ["-i", p]);
      const scales = stills.map((_, i) => `[${i}:v]scale=360:640[v${i}]`).join(";");
      const tags = stills.map((_, i) => `[v${i}]`).join("");
      const layouts = stills.map((_, i) => `${(i % cols) * 360}_${Math.floor(i / cols) * 640}`).join("|");
      const sheetPath = path.join(outDir, "preview_contact_sheet.jpg");
      execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", `${scales};${tags}xstack=inputs=${stills.length}:layout=${layouts}:fill=black`, sheetPath], { stdio: "inherit" });
      console.log("[Preview Gate Passed]", sheetPath);
      return;
    }

    for (let i = 0; i < timeline.segments.length; i++) {
      const s = timeline.segments[i];
      const segDir = path.join(projectDir, s.frameDir);
      fs.mkdirSync(segDir, { recursive: true });
      for (let f = 0; f < s.frames; f++) {
        await evalJs(cdp, `window.__setDeckTime(${(s.from + f / FPS).toFixed(6)})`);
        const shot = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 95, fromSurface: true });
        fs.writeFileSync(path.join(segDir, `frame_${String(f).padStart(5, "0")}.jpg`), Buffer.from(shot.data, "base64"));
      }
    }
  } finally {
    try { cdp.close(); } catch {}
    try { proc.kill(); } catch {}
    await new Promise((r) => setTimeout(r, 300));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
  if (!preview) execFileSync("node", [path.join(__dirname, "assemble-deck.mjs"), "--project", projectDir], { stdio: "inherit" });
}

main().catch((err) => { console.error(err); process.exit(1); });
