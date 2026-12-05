import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LIB_ROOT = path.resolve(__dirname, "..");
const FPS = 30;

const args = process.argv.slice(2);
let projectDir = process.cwd();
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--project" && args[i + 1]) projectDir = path.resolve(args[++i]);
}

const timeline = JSON.parse(fs.readFileSync(path.join(projectDir, "时间线.json"), "utf8"));
const { segments, totalDuration, bgm, title } = timeline;
const segDir = path.join(projectDir, "分段");
fs.mkdirSync(segDir, { recursive: true });

function measureMeanVolume(filePath) {
  const sp = spawnSync("ffmpeg", ["-v", "info", "-i", filePath, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" });
  const m = ((sp.stderr || "") + "\n" + (sp.stdout || "")).match(/mean_volume:\s*([-0-9.]+)\s*dB/);
  return m ? Number(m[1]) : -22.0;
}

const segFiles = [];
for (let i = 0; i < segments.length; i++) {
  const s = segments[i];
  const outSeg = path.join(segDir, `seg_${String(i).padStart(2, "0")}_${s.id}.mp4`);
  const framePattern = path.join(projectDir, s.framePattern);
  execFileSync("ffmpeg", [
    "-v", "error", "-y", "-threads", "2", "-framerate", String(FPS), "-start_number", "0", "-i", framePattern,
    "-frames:v", String(s.frames), "-vf", "format=yuv420p", "-r", String(FPS),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", outSeg,
  ], { stdio: "inherit" });
  segFiles.push(outSeg);
}

const concatTxt = path.join(segDir, "concat.txt");
fs.writeFileSync(concatTxt, segFiles.map((f) => `file '${path.basename(f)}'`).join("\n"), "utf8");
const videoOnly = path.join(segDir, "video_only.mp4");
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", concatTxt, "-c:v", "copy", videoOnly], { stdio: "inherit" });

const extraInputs = [];
const filters = [];
let inIdx = 1;
let bgmPad = null;

if (bgm && fs.existsSync(bgm)) {
  const fadeStart = Math.max(0, totalDuration - 1.0).toFixed(3);
  const bgmGain = Math.min(8.0, Math.max(0.05, Math.pow(10, (-25.5 - measureMeanVolume(bgm)) / 20)));
  extraInputs.push("-stream_loop", "-1", "-i", bgm);
  filters.push(`[${inIdx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${bgmGain.toFixed(3)},atrim=duration=${totalDuration.toFixed(6)},afade=t=out:st=${fadeStart}:d=1.0[bed_raw]`);
  bgmPad = "[bed_raw]";
  inIdx++;
}

const sfxOpen = path.join(LIB_ROOT, "assets/sfx_open.wav");
const sfxClose = path.join(LIB_ROOT, "assets/sfx_close.wav");
const sfxPads = [];
const speechPads = [];

for (const s of segments) {
  const sfxFile = s.sfx === "open" ? sfxOpen : s.sfx === "close" ? sfxClose : null;
  if (sfxFile && fs.existsSync(sfxFile)) {
    extraInputs.push("-i", sfxFile);
    filters.push(`[${inIdx}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=duration=0.45,volume=0.22,adelay=${Math.round(s.from * 1000)}:all=1[sfx_${inIdx}]`);
    sfxPads.push(`[sfx_${inIdx}]`);
    inIdx++;
  }
  if (s.wav && s.voiceAt != null) {
    extraInputs.push("-i", s.wav);
    const tStart = typeof s.trimStart === "number" ? s.trimStart : 0;
    const tEnd = typeof s.trimEnd === "number" ? s.trimEnd : (s.speechDur ? tStart + s.speechDur : 30);
    const fadeOutStart = Math.max(0, Math.max(0.25, tEnd - tStart) - 0.055).toFixed(3);
    filters.push(`[${inIdx}:a]atrim=start=${tStart.toFixed(3)}:end=${tEnd.toFixed(3)},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,highpass=f=85,afade=t=in:st=0:d=0.025,afade=t=out:st=${fadeOutStart}:d=0.050,volume=1.30,adelay=${Math.round(s.voiceAt * 1000)}:all=1[v_${inIdx}]`);
    speechPads.push(`[v_${inIdx}]`);
    inIdx++;
  }
}

const finalMixPads = [];
if (speechPads.length > 0 && bgmPad) {
  if (speechPads.length === 1) filters.push(`${speechPads[0]}asplit=2[speech_mix][speech_sc]`);
  else filters.push(`${speechPads.join("")}amix=inputs=${speechPads.length}:normalize=0,asplit=2[speech_mix][speech_sc]`);
  filters.push(`[bed_raw][speech_sc]sidechaincompress=threshold=0.025:ratio=4.5:attack=40:release=450[bed_ducked]`);
  finalMixPads.push("[bed_ducked]", "[speech_mix]");
} else {
  if (bgmPad) finalMixPads.push(bgmPad);
  finalMixPads.push(...speechPads);
}
finalMixPads.push(...sfxPads);

if (finalMixPads.length === 0) filters.push(`anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${totalDuration.toFixed(6)}[outa]`);
else filters.push(`${finalMixPads.join("")}amix=inputs=${finalMixPads.length}:normalize=0,alimiter=limit=0.89:latency=1,atrim=duration=${totalDuration.toFixed(6)}[outa]`);

const safeName = (title || "成片").replace(/[\\/:*?"<>|]/g, "_");
const outMp4 = path.join(projectDir, `成片_${safeName}.mp4`);
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", videoOnly, ...extraInputs, "-filter_complex", filters.join(";"), "-map", "0:v", "-map", "[outa]", "-t", totalDuration.toFixed(6), "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", outMp4], { stdio: "inherit" });
console.log("Final MP4 assembled:", outMp4);
