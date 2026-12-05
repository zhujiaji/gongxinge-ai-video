# 音频与依赖说明

- 运行 `npm run assets` 可调用本地 `ffmpeg` 合成 3 个无版权演示音频（`bgm_demo.wav`、`sfx_open.wav`、`sfx_close.wav`）。
- 仓库不内置任何个人录音或私有音色文件；接入自有配音请在各项目 `story.json` 中使用 `presetWav`，或通过环境变量配置本机 Voicebox (`VOICEBOX_BASE`、`VOICEBOX_PROFILE`)。
