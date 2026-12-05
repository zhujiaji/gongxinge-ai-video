<div align="center">

# 攻心哥 AI 自动剪辑流 · GongXinGe AI Video (Starter)

### 把 `story.json` 口播脚本变成竖屏 `1080×1920` 动态视频的开源自动剪辑引擎与 AI Skill

[![License: MIT](https://img.shields.io/badge/License-MIT-gold.svg)](LICENSE)
[**访问实战官网 & 组件展示 ↗**](https://gongxinge.pages.dev) · [快速开始](#30-秒快速上手) · [AI Skill 用法](#直接交给-ai-agent-使用) · [English](README_EN.md)

</div>

---

这是我在日常制作 AI 实战短视频中沉淀下来的 **多 Agent 自动剪辑核心引擎与标准 Skill**（开源入门版）。

不再千篇一律只用"暗黑背景＋金字边框盒"——引擎内置 **6 套自适应主题皮肤**（`ivory-editorial` 极简白昼研报 / `cyber-cyan` 极客青蓝 / `blueprint-amber` 暖纸工程 / `crimson-finance` 红白金融 / `warm-daylight` 暖阳日记 / `obsidian-gold` 黑金商业），支持无框通透 `clean` / 实体纸卡 `paper` 混排与顶部进度条，根据标题和内容自动切换画风：

1. **参考视频转写拆解**（`engine/transcribe.py` 本机 Whisper 免费生成时间码逐字稿）
2. **结构化分镜规划**（`story.json` + 自动匹配主题、防重复组件与字幕遮挡门禁校验）
3. **无头浏览器逐帧渲染**（Chrome CDP + GSAP 30fps 多主题竖屏画布）
4. **三轨混音合成与质检**（人声/BGM 自动侧链闪避 `sidechaincompress` + 峰值限幅 + `verify-deck.ps1` 12 帧抽检）
5. **主题联动封面导出**（`engine/render-cover.mjs`）

---

## 开源入门版 vs 实战进阶完整版（`gongxinge.pages.dev`）

为了方便新手 0 门槛跑通流程，本仓库聚焦**完整核心引擎 + Skill 编排 + 4 套标准入门视觉组件**；同时将高阶数据可视化与商业实战配套保留在官网：

| 模块 | 本仓库开源入门版（MIT） | 官网进阶配套（[gongxinge.pages.dev](https://gongxinge.pages.dev)） |
| --- | --- | --- |
| **自动化剪辑引擎** | ✅ 完整核心 CDP 渲染 + FFmpeg 混音 + QC 验收 | ✅ 全功能扩展（含透明 Alpha 叠加 & 锁帧校准） |
| **AI 自动剪辑 Skill** | ✅ [`skills/ai-auto-cut/SKILL.md`](skills/ai-auto-cut/SKILL.md) 开箱即用 | ✅ 配套选题规范、多平台采集同步工作流（千帆工作台） |
| **竖屏视觉组件** | ✅ 4 套入门核心组件（`hero_profile` / `brand_card` / `mechanism_flow` / `ab_vote_outro`） | ✅ **全套 12+ 进阶组件**：双线折线对比、逐柱生长图、时间轴、双卡冲突、语录高亮、红叉否定、真人出镜口型锁帧 (`camera_presenter`) 与画中画 (`video_showcase`) |
| **个性化交付** | 自助克隆即用 | ✅ 个人克隆音色配置、专属品牌模板换肤、1对1 陪跑调通与全自动代剪辑接单 |

---

## 视觉预览（Starter Demo）

运行内置示例后自动生成的 1080×1920 门禁预检拼图与 3:4 封面：

<p align="center">
  <img src="docs/assets/starter_preview_sheet.jpg" alt="入门 4 组件预览拼图" width="520">
  <img src="docs/assets/starter_cover.png" alt="自动生成封面" width="250">
</p>

---

## 30 秒快速上手

### 环境准备
- **Node.js 18+**（推荐 20+）
- **FFmpeg / FFprobe**（加入系统 PATH）
- **Google Chrome 或 Microsoft Edge**（可通过环境变量 `CHROME_PATH` 指定路径）
- *(可选)* **Python + `openai-whisper` / `faster-whisper`**（仅用于 `transcribe.py` 对标转写）

### 运行入门示例

```bash
git clone https://github.com/zhujiaji/gongxinge-ai-video.git
cd gongxinge-ai-video

# 1. 安装依赖（gsap + ws）
npm install

# 2. 用 FFmpeg 合成免版权演示背景音与转场音效
npm run assets

# 3. 跑一次门禁校验与 4 帧排版预检拼图
npm run demo:preview

# 4. 正式逐帧渲染并合成 1080×1920 成片 MP4
npm run demo:render

# 5. 生成 3:4 封面图
npm run demo:cover
```

> 产出的预检拼图位于 `examples/starter-demo/预览检查/preview_contact_sheet.jpg`，成片 MP4 位于 `examples/starter-demo/成片_多Agent自动剪辑入门示例.mp4`。

---

## 直接交给 AI Agent 使用

把本仓库克隆到你的项目目录（或把 `skills/ai-auto-cut` 复制到 `.agents/skills/` / `.codex/skills/`），直接对你的 AI 助手说：

> 「请先阅读 `skills/ai-auto-cut/SKILL.md`，结合我想讲的主题帮我写好 `story.json`，先跑 `--preview` 门禁检查把拼图给我确认，再合成最终视频与封面。」

多 Agent 分工最佳实践（参见 [`docs/architecture.md`](docs/architecture.md)）：
- **规划 Agent**：负责拆对标结构、写八段口播稿、挑组件样式、审核 `preview_contact_sheet.jpg`。
- **执行 Agent**：负责跑 Whisper 转写、运行渲染与混音、跑 `verify-deck.ps1` 验收。

---

## 相关链接

- 🌐 **实战官网 / 完整组件展示 / 实战工作台 / 定制与代剪辑**：[https://gongxinge.pages.dev](https://gongxinge.pages.dev)
- 💬 微信交流（来意备注 `GitHub`）：`19827036828`
