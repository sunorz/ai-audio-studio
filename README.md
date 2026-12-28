[中文](README.zh-CN.md)

# 声韵工坊 · AI Audio Studio

**Free Chinese voiceover in your browser — no sign-up, no API key, no tokens.**

[▶ Try it online](https://sunorz.github.io/ai-audio-studio/) · [⭐ Star this repo](https://github.com/sunorz/ai-audio-studio)

Type Chinese (or mixed Chinese–English), pick a voice, generate, and export a WAV. The free static version runs the open-source [Kokoro-82M Chinese model](https://huggingface.co/onnx-community/Kokoro-82M-v1.1-zh-ONNX) entirely in your browser via WebGPU / WASM. Your text never leaves your machine.

> First use downloads the model from Hugging Face and caches it in the browser, so the first generation takes a while and needs a network that can reach Hugging Face. After that it is cached.

## What it does

- **5 Chinese voices** — two female, three male (clear, soft, relaxed, deep, full)
- **Multi-character timeline** — assign lines to different characters, arrange clips, align them against video segments
- **Pronunciation control** — pinyin / polyphone correction so names and rare characters read the way you intend
- **Pause markers** — write `[停顿 0.5s]` in the script for a real beat of silence
- **Speed & pitch** per character, mixed Chinese–English reading
- **WAV export** of single clips or the mixed timeline

Good for short-video narration, audiobook drafts, multi-character dialogue, and quick voiceover tests.

## Free static version vs. full version

| | Free static (GitHub Pages) | Full version (self-hosted backend) |
|---|---|---|
| Engine | Kokoro-82M Chinese, in-browser | Gemini TTS via your own API key |
| Cost | Free, zero tokens | Your Gemini quota |
| Voices | 5 Kokoro voices (persona presets map onto these) | Gemini voices + persona presets |
| Dialects, breaths, whispers, non-verbal sounds | — | ✓ |
| Sign-up / key | None | `GEMINI_API_KEY` in `.env` |

The interface detects whether a backend is present: on GitHub Pages it stays in zero-token browser mode automatically.

## Run it yourself

```bash
git clone https://github.com/sunorz/ai-audio-studio.git
cd ai-audio-studio
npm install
npm run build   # static site in dist/ — deploy anywhere
```

For the full version with Gemini TTS:

```bash
cp .env.example .env   # put your GEMINI_API_KEY in .env
npm run dev            # http://localhost:3000
```

## Also by Sunplace

- [照顾月亮 · Take Care of the Moon](https://github.com/sunorz/toys) — a moon you can poke, rub and spin; no score, no losing
- [NightSky](https://github.com/sunorz/NightSky) — tonight's real moon phase over a procedural starfield

## License

[Sunplace Non-Commercial Attribution License (SNCAL) v1.0](LICENSE) — free for personal, learning and non-profit use with attribution; commercial use needs written permission. The Kokoro model itself is Apache-2.0 (see its model card).

© 2026 Sunplace
