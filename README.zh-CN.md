[English](README.md)

# 声韵工坊 · AI Audio Studio

**浏览器里免费中文配音——不用注册、不用填 API Key、零 Token。**

[▶ 在线试用](https://sunorz.github.io/ai-audio-studio/) · [⭐ 给个 Star](https://github.com/sunorz/ai-audio-studio)

输入中文（或中英混排），选个音色，生成，导出 WAV。免费静态版把开源的 [Kokoro-82M 中文模型](https://huggingface.co/onnx-community/Kokoro-82M-v1.1-zh-ONNX) 整个跑在你的浏览器里（WebGPU / WASM），文本不离开你的电脑。

> 首次使用要从 Hugging Face 下载模型并缓存在浏览器里，所以第一次生成要等一会儿，网络也得能连上 Hugging Face；之后就走缓存了。

## 能干什么

- **5 个中文音色**——两女三男：清亮、轻柔、松弛、低沉、饱满
- **多角色时间线**——台词分给不同角色，片段编排，还能对着视频片段对轨
- **读音修正**——拼音 / 多音字标注，人名和生僻字按你想要的读
- **停顿标记**——稿子里写 `[停顿 0.5s]`，就是一拍真留白
- **语速与音调**按角色调，中英混读
- **导出 WAV**——单片段或整条时间线混音

适合短视频旁白、有声书草稿、多角色对话、先听个大概的配音测试。

## 免费静态版 vs 完整版

| | 免费静态版（GitHub Pages） | 完整版（自备后端） |
|---|---|---|
| 引擎 | Kokoro-82M 中文，浏览器内运行 | Gemini TTS，用你自己的 API Key |
| 费用 | 免费，零 Token | 走你的 Gemini 额度 |
| 音色 | 5 个 Kokoro 音色（人设预设落到这 5 个声音上） | Gemini 音色 + 人设预设 |
| 方言、喘气、悄悄话、非语言音效 | — | ✓ |
| 注册 / Key | 都不用 | `.env` 里填 `GEMINI_API_KEY` |

界面会自己探测有没有后端：在 GitHub Pages 上自动停留在零 Token 浏览器模式。

## 自己跑

```bash
git clone https://github.com/sunorz/ai-audio-studio.git
cd ai-audio-studio
npm install
npm run build   # 静态站输出到 dist/，随便部署
```

要带 Gemini TTS 的完整版：

```bash
cp .env.example .env   # 在 .env 里填你的 GEMINI_API_KEY
npm run dev            # http://localhost:3000
```

## Sunplace 的其他作品

- [照顾月亮](https://github.com/sunorz/toys)——一颗能按、能搓、能转的月亮，没有分数，不会输
- [NightSky](https://github.com/sunorz/NightSky)——今晚真实的月相，配一片程序生成的星空

## 许可证

[Sunplace 非商业署名许可证（SNCAL）v1.0](LICENSE)——个人、学习、非营利用途免费使用并署名；商业使用需书面许可。Kokoro 模型本身是 Apache-2.0（见其模型卡）。

© 2026 Sunplace
