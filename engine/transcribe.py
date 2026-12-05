"""Transcribe downloaded Douyin/Bilibili audio or video into SRT, TXT, and JSON using local Whisper."""
import argparse
import json
import subprocess
from pathlib import Path
import numpy as np


def fmt_ts(sec: float) -> str:
    ms = int(round(max(0.0, sec) * 1000))
    hh, rem = divmod(ms, 3600_000)
    mm, rem = divmod(rem, 60_000)
    ss, msec = divmod(rem, 1000)
    return f"{hh:02d}:{mm:02d}:{ss:02d},{msec:03d}"


def decode_audio_ffmpeg(media_path: Path, sample_rate: int = 16000) -> np.ndarray:
    proc = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(media_path), "-vn", "-ac", "1", "-ar", str(sample_rate), "-f", "f32le", "pipe:1"],
        capture_output=True,
        check=True,
    )
    return np.frombuffer(proc.stdout, dtype=np.float32)


def run_transcribe(media_path: Path, model_size: str, language: str):
    import torch

    has_cuda = torch.cuda.is_available()
    audio = decode_audio_ffmpeg(media_path, 16000)
    try:
        from faster_whisper import WhisperModel

        device = "cuda" if has_cuda else "cpu"
        compute = "float16" if has_cuda else "int8"
        model = WhisperModel(model_size, device=device, compute_type=compute)
        segs, info = model.transcribe(audio, language=language, vad_filter=True)
        items = [{"start": round(float(s.start), 3), "end": round(float(s.end), 3), "text": s.text.strip()} for s in segs if s.text.strip()]
        return items, info.language
    except Exception as exc:
        print(f"[Whisper] faster-whisper fallback to openai-whisper ({exc})")
        import whisper

        model = whisper.load_model(model_size, device="cuda" if has_cuda else "cpu")
        res = model.transcribe(audio, language=language)
        items = [{"start": round(float(s["start"]), 3), "end": round(float(s["end"]), 3), "text": s["text"].strip()} for s in res.get("segments", []) if s.get("text", "").strip()]
        return items, res.get("language", language)


def main() -> None:
    parser = argparse.ArgumentParser(description="Transcribe media with local Whisper.")
    parser.add_argument("--input", required=True, help="Path to local video/audio file")
    parser.add_argument("--out-dir", required=True, help="Directory to write transcript.json / .srt / .txt")
    parser.add_argument("--model", default="small", help="Whisper model size: tiny/base/small/medium/large-v3")
    parser.add_argument("--language", default="zh", help="Language code (default: zh)")
    args = parser.parse_args()

    in_path = Path(args.input).resolve()
    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    segments, lang = run_transcribe(in_path, args.model, args.language)

    (out_dir / "transcript.json").write_text(json.dumps({"source": str(in_path), "language": lang, "segments": segments}, ensure_ascii=False, indent=2), encoding="utf-8")
    (out_dir / "transcript.txt").write_text("\n".join(f"[{s['start']:.2f}s - {s['end']:.2f}s] {s['text']}" for s in segments), encoding="utf-8")
    srt_lines = []
    for idx, s in enumerate(segments, 1):
        srt_lines.extend([str(idx), f"{fmt_ts(s['start'])} --> {fmt_ts(s['end'])}", s["text"], ""])
    (out_dir / "transcript.srt").write_text("\n".join(srt_lines), encoding="utf-8")
    print(f"Transcribed {len(segments)} segments ({lang}) -> {out_dir}")


if __name__ == "__main__":
    main()
