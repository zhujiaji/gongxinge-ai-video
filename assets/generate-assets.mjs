import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
fs.mkdirSync(__dirname, { recursive: true });

// Generate lightweight royalty-free ambient pad and transition SFX via FFmpeg lavfi.
function gen(outName, args) {
  const target = path.join(__dirname, outName);
  execFileSync("ffmpeg", ["-v", "error", "-y", ...args, target], { stdio: "inherit" });
  console.log("Generated:", target);
}

gen("bgm_demo.wav", [
  "-f", "lavfi",
  "-i", "sine=frequency=110:duration=16,volume=0.14",
  "-f", "lavfi",
  "-i", "sine=frequency=164.81:duration=16,volume=0.09",
  "-f", "lavfi",
  "-i", "sine=frequency=220:duration=16,volume=0.06",
  "-filter_complex", "[0:a][1:a][2:a]amix=inputs=3:normalize=0,lowpass=f=680,afade=t=in:st=0:d=1.2,afade=t=out:st=14.8:d=1.2",
  "-ar", "44100", "-ac", "2",
]);

gen("sfx_open.wav", [
  "-f", "lavfi",
  "-i", "sine=frequency=520:duration=0.22,volume=0.18",
  "-af", "afade=t=in:st=0:d=0.02,afade=t=out:st=0.08:d=0.14",
  "-ar", "44100", "-ac", "2",
]);

gen("sfx_close.wav", [
  "-f", "lavfi",
  "-i", "sine=frequency=380:duration=0.25,volume=0.16",
  "-af", "afade=t=in:st=0:d=0.02,afade=t=out:st=0.08:d=0.17",
  "-ar", "44100", "-ac", "2",
]);
