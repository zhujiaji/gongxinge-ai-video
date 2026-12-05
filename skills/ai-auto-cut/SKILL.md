---
name: ai-auto-cut
description: 使用多 Agent 分工 + Chrome CDP + GSAP + Voicebox/真人口播 + FFmpeg，从“选题与对标链接”自动完成拆解、写八段式口播稿、生成 story.json、预览门禁检查、逐帧合成 MP4、成片质检与封面渲染的完整短视频自动剪辑工作流。
---

# AI 自动剪辑工作流 Skill（攻心哥 AI 实战 · 开源入门版）

> 更多进阶动态组件（双卡对比、数据折线/柱状图、语录高亮、真人出镜口型锁帧、画中画混剪与千帆工作台自动化采集）请见官网：**[gongxinge.pages.dev](https://gongxinge.pages.dev)**

## 多 Agent 分工角色建议

1. **主控策划 Agent（规划与审美）**：拆解对标视频的标题/节奏/互动钩子，重写去同质化八段口播，确定每段选用的 `catalog.starter.json` 组件，审核最终预览与成片。
2. **执行工程 Agent（素材与跑批）**：下载/抽帧/用 `engine/transcribe.py` 做 Whisper 逐字稿转写、校验 JSON 格式、调用渲染与 `engine/verify-deck.ps1` 自动验收。

---

## 执行步骤

### 第一步：对标拆解（如果用户给了参考链接或素材）
- 提取参考作品音视频，使用 `python engine/transcribe.py --input <video.mp4> --out-dir <dir>` 生成带时间码逐字稿；用 `ffmpeg` 每 4 秒抽帧审看画面转场。
- 整理「标题封面、分段结构、画面节奏、评论区卡点、二创切入点」，严禁直接照搬原片连续 16 字文案或编造未实测数据。

### 第二步：定视觉主题、选版式节奏，再按八段写口播与 `story.json`
- **绝对禁止千篇一律「暗黑背景＋金字双边框盒」**：写脚本前必须先根据标题、领域和情绪在 `theme`（支持 `"auto"` 自动匹配或显式指定）中选择最合适的一套主题皮肤：
  - `ivory-editorial`（极简白昼研报风：暖白底 `#f5f6f8` + 深墨黑字，适合行业月报/盘点/榜单对比）
  - `cyber-cyan`（极客青蓝风：深海蓝 + 电光青/薄荷绿，适合写代码/Agent/工作流实操）
  - `blueprint-amber`（暖纸工程图风：橄榄深底 + 羊皮纸框，适合硬件/系统原理拆解）
  - `crimson-finance`（红白新闻金融风：亮白数据纸 + 珊瑚红告警，适合股价财报/反转避坑）
  - `warm-daylight`（暖阳奶咖风：浅米底 + 焦糖棕，适合日记/经历故事/日常复盘）
  - `obsidian-gold`（经典黑金风：仅作为商业重资产拆解备选，禁止连续两期默认使用）
- **片内每幕混合版式（拒绝全片盒子套娃）**：通过给每段设置 `"surface": "clean" | "paper" | "card"`（默认已由引擎按段自动交替），让**无边框通透大字、亮白实体纸卡和轻框卡**交替出现，并可开启 `"showProgress": true` 与 `"progressTag"` 呈现顶部进度条，保持每一幕都有视觉新鲜感。
- **如遇复杂多变场长视频，主控可派发 Codex 先做抽帧与转写拆解**后再回流写分镜。

按八段结构撰写口播：
1. **爆点**（前 15 字直接抛结果或问题）
2. **说清楚**（对谁有用、适用边界）
3. **预告**（看完能做出什么具体成果）
4. **品牌卡**（`brand_card` 过渡 2-3 秒）
5. **正文**（用 `mechanism_flow` 等组件逐层展示）
6. **收束**（给观众一句话验收方法）
7. **钩子**（`ab_vote_outro` 抛出单一 A/B 开放问题）
8. **固定结尾**（引导关注 / 领开源资料）

规则：
- 检查 `catalog.starter.json` 确认组件名与 `required_fields` 完整；
- **相邻两段禁止使用相同组件**；
- 每句台词放在 `captions: [{"text": "字幕", "spoken": "口播读法"}]`。

### 第三步：预览门禁检查（必跑，零成片浪费）
```bash
npm run assets   # 首次运行生成无版权演示 BGM 与 SFX
node engine/render-deck.mjs --project <你的工程目录> --preview
```
检查生成的 `预览检查/preview_contact_sheet.jpg`：
- 若脚本抛 `[Stage Gate Layout Fail]`，说明卡片文字过高遮挡字幕区，立即精简文字后重跑；
- 确认排版无截断、无重叠后再进入合成。

### 第四步：配音（3 选 1）与正式合成 MP4
1. **放入预录人声 WAV**：按 `配音/00_<id>.wav` 命名或直接在片段里指定 `"presetWav": "./xxx.wav"`；
2. **接入本机 Voicebox**：启动 Voicebox 服务后通过环境变量传入 `VOICEBOX_PROFILE` 再运行；
3. **无声学/节奏试跑**：不放 WAV 也可以直接基于字数估算时长合出测试视频。

运行完整渲染与三轨侧链混音：
```bash
node engine/render-deck.mjs --project <你的工程目录>
```

### 第五步：成片自动化质量验收与封面生成
```powershell
powershell -ExecutionPolicy Bypass -File engine/verify-deck.ps1 -VideoPath <成片.mp4> -OutDir <工程目录/成片验收>
node engine/render-cover.mjs --project <工程目录> --line1 "主标题第一行" --line2 "第二行痛点" --line3 "第三行结论"
```
查看 `成片验收/qc_contact_sheet.jpg` 与音频响度均值后再交付发布。
