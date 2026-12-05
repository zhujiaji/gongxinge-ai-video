# 多 Agent 自动剪辑工作流架构说明

## 1. 为什么拆成「想」与「做」

把内容创意、口播口吻、视觉节奏交给**主控编排模型**，把语音转写、门禁预检、逐帧渲染、音频混音和质量抽帧交给**可复用脚本与执行 Agent**：

```
主题 / 对标链接
   ├─▶ 执行层：transcribe.py (本地 Whisper) + FFmpeg 抽帧（0 Token）
   ├─▶ 思考层：主控 Agent 按 8 段公式输出 story.json（避免超过 16 字照搬）
   ├─▶ 门禁层：render-deck.mjs --preview（Chrome CDP 检测字幕是否被遮挡）
   ├─▶ 制作层：可选 presetWav / Voicebox / 实拍音轨 + 30fps 导出 + sidechain 混音
   └─▶ 验收层：verify-deck.ps1（ffprobe + 全解码 + 黑闪检测 + 响度检测 + 12 帧拼图）
```

## 2. 免费开源入门组件清单（Starter 4 件套）

1. `hero_profile`：开场人物/主题锚点卡
2. `brand_card`：品牌切换与卖点标签卡
3. `mechanism_flow`：三步流程与机制演示卡
4. `ab_vote_outro`：片尾 A/B 评论区互动投票卡

## 3. 进阶商业交付能力（详见 gongxinge.pages.dev）

- **12+ 全套视觉组件**：含 `paradox_cards`、`line_compare`、`bar_growth`、`timeline_steps`、`quote_highlight`、`myth_vs_truth`、`camera_presenter`（真人出镜口型锁帧）与 `video_showcase`（B-roll 画中画混剪）。
- **千帆云递工作台联动**：爆款库自动采集 → 飞书多维表格双向同步 → Codex 生成选题 → 一键送入制作排期。
