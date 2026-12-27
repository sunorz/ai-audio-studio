import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Dedicated v1beta client for Gemini 3.8 TTS models
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ALLOWED_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);
const ALLOWED_MODELS = new Set(["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"]);
const ALLOWED_LANGUAGES = new Set(["auto", "zh-CN", "en-US", "bilingual"]);

const SAMPLE_RATE = 24000;
const BYTES_PER_SAMPLE = 2; // 16-bit PCM mono
const MAX_TEXT_LENGTH = 4000;
const MAX_SEGMENTS = 10;
const MAX_SINGLE_PAUSE_SEC = 5;
const MAX_TOTAL_PAUSE_SEC = 15;

interface TtsRequestBody {
  text?: unknown;
  model?: unknown;
  mode?: unknown;
  language?: unknown;
  voice?: unknown;
  secondaryVoice?: unknown;
  speakerAName?: unknown;
  speakerBName?: unknown;
  gender?: unknown;
  age?: unknown;
  dialect?: unknown;
  stylePreset?: unknown;
  speed?: unknown;
  pitch?: unknown;
  pauseLevel?: unknown;
  breathLevel?: unknown;
  autoBreath?: unknown;
  customDirection?: unknown;
  pronunciations?: unknown;
  anchors?: unknown;
}

interface ParsedSegment {
  type: "speech" | "pause";
  text?: string;
  durationSec?: number;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeShortText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen);
}

function isExplicitEnglishDialect(dialect: string): boolean {
  return /American|British|Australian|Scottish|New York|Indian English|Southern American|Received Pronunciation/i.test(
    dialect
  );
}

function detectLanguageCode(text: string, requestedLang: string, dialect: string): string {
  const hasCjk = /[\u4e00-\u9fff]/.test(text);
  const hasLatin = /[A-Za-z]/.test(text);

  // Any mixed Chinese + English text anchors to a Chinese actor keeping one consistent voice
  if (hasCjk && hasLatin) {
    return "cmn-CN";
  }
  if (hasCjk) {
    return "cmn-CN";
  }
  // Pure English text: respect explicit English accent or default to en-US unless a Chinese dialect is explicitly chosen
  if (hasLatin && isExplicitEnglishDialect(dialect)) {
    return "en-US";
  }
  if (requestedLang === "zh-CN") return "cmn-CN";
  if (requestedLang === "en-US") return "en-US";
  if (hasLatin && !/Mandarin|Cantonese|Sichuan|Beijing|Shanghai|Henan|Shaanxi|Hunan|Taiwanese|普通话|粤语|四川|东北|台湾|北京|上海|河南|陕西|湖南/i.test(dialect)) {
    return "en-US";
  }
  return "cmn-CN";
}

function buildSpeedDescriptor(speed: number): string {
  if (speed <= 0.72) return "very slow, deliberate, unhurried pace (around 0.65x–0.75x normal speed)";
  if (speed <= 0.88) return "relaxed, slightly slower pace (around 0.8x–0.9x normal speed)";
  if (speed <= 1.08) return "natural conversational pace (1.0x speed)";
  if (speed <= 1.28) return "brisk, lively, slightly faster pace (around 1.15x–1.25x normal speed)";
  return "fast, energetic, rapid-fire pace (around 1.35x–1.55x normal speed)";
}

function buildPauseDescriptor(pauseLevel: number): string {
  if (pauseLevel <= 0.7) return "keep pauses tight and brisk between clauses and sentences";
  if (pauseLevel <= 1.1) return "use natural, well-timed punctuation pauses";
  if (pauseLevel <= 1.55) return "extend pauses noticeably after commas, periods, and paragraph breaks so thoughts breathe";
  return "use long, unhurried, dramatic pauses between sentences and paragraphs with reflective silence";
}

function buildBreathDescriptor(breathLevel: number): string {
  if (breathLevel <= 0) return "clean studio delivery with minimal audible breath sounds";
  if (breathLevel === 1) return "include subtle, realistic natural intake breaths between longer phrases";
  if (breathLevel === 2) {
    return "deliver with clearly audible, natural human breathing, soft gasps/inhales before key phrases, gentle exhalations, and authentic vocal texture";
  }
  return "deliver with rich, lifelike human breathiness—distinct natural inhales, occasional light gasps, tired/relieved sighs, and raw micro-pauses for intimate realism";
}

function buildPitchDescriptor(pitch: number): string {
  if (pitch <= -4) return "significantly lower, deeper vocal pitch with rich chest resonance";
  if (pitch <= -2) return "moderately lower, warmer vocal pitch register";
  if (pitch === -1) return "slightly lower vocal pitch than baseline";
  if (pitch === 1) return "slightly higher, lighter vocal pitch than baseline";
  if (pitch <= 3) return "moderately higher, brighter vocal pitch register";
  if (pitch >= 4) return "significantly higher, elevated, lighter vocal pitch";
  return "";
}

function buildStylePrompt(params: {
  text: string;
  gender: string;
  age: string;
  dialect: string;
  stylePreset: string;
  speed: number;
  pitch: number;
  pauseLevel: number;
  breathLevel: number;
  customDirection: string;
  pronunciations: Array<{ term: string; pinyin: string }>;
  anchors: Array<{ index: number; text: string; pinyin: string; context: string }>;
  deliverySpans?: {
    pantSpans: string[];
    whisperSpans: string[];
    hasStandalonePant: boolean;
    hasStandaloneWhisper: boolean;
  };
}): string {
  const parts: string[] = [];
  const hasCjk = /[\u4e00-\u9fff]/.test(params.text);
  const hasLatin = /[A-Za-z]/.test(params.text);
  const pureEnglishWithEnAccent = !hasCjk && hasLatin && isExplicitEnglishDialect(params.dialect);

  if (!pureEnglishWithEnAccent) {
    parts.push(
      "Perform as a single consistent native Chinese voice actor throughout the entire line. Whenever English words, names, or phrases appear mixed into Chinese, read them naturally in the exact same voice, tone, mood, pace, and character persona—never switch speaker identity, accent energy, or announcer register"
    );
  }
  if (params.gender) {
    parts.push(`Gender presentation: ${params.gender}`);
  }
  if (params.age) {
    parts.push(`Speaker age persona: ${params.age}`);
  }
  if (params.dialect) {
    parts.push(`Accent / dialect: ${params.dialect}`);
  }
  if (params.stylePreset) {
    parts.push(`Tone & style: ${params.stylePreset}`);
  }
  parts.push(`Speaking rate: ${buildSpeedDescriptor(params.speed)}`);
  const pitchDesc = buildPitchDescriptor(params.pitch);
  if (pitchDesc) {
    parts.push(`Vocal pitch / register: ${pitchDesc}`);
  }
  parts.push(`Pauses & phrasing: ${buildPauseDescriptor(params.pauseLevel)}`);
  parts.push(`Breathing & realism: ${buildBreathDescriptor(params.breathLevel)}`);

  if (params.pronunciations.length > 0) {
    const rules = params.pronunciations
      .map((item) => `"${item.term}" MUST be pronounced as "${item.pinyin}"`)
      .join("; ");
    parts.push(`General Chinese polyphonic pronunciation overrides (unless overridden by a specific occurrence anchor below): ${rules}`);
  }

  if (params.anchors.length > 0) {
    const anchorRules = params.anchors
      .map(
        (item, idx) =>
          `Anchor #${idx + 1} (${item.context}): pronounce "${item.text}" STRICTLY as "${item.pinyin}"`
      )
      .join("; ");
    parts.push(
      `Highest-priority per-occurrence Mandarin pronunciation anchors (follow exact tones at each specific location): ${anchorRules}`
    );
  }

  if (params.customDirection) {
    parts.push(`Additional vocal direction: ${params.customDirection}`);
  }

  const matchedFx = detectVocalFxTags(params.text);
  const pureNonVerbal = isPureNonVerbalText(params.text);

  if (pureNonVerbal && matchedFx.length > 0) {
    const fxDetails = matchedFx
      .map((tag) => VOCAL_FX_DIRECTIONS[tag])
      .filter(Boolean)
      .join("; ");
    const nonVerbalParts: string[] = [
      `NON-VERBAL VOCALIZATION ONLY: Produce ZERO spoken words, zero dialogue syllables, and NEVER read any tag names aloud. Perform ONLY authentic human vocal-cord vibration and breathing matching this direction: ${fxDetails}`,
    ];
    if (params.gender) nonVerbalParts.push(`Gender presentation: ${params.gender}`);
    if (params.age) nonVerbalParts.push(`Speaker age persona: ${params.age}`);
    const nvPitch = buildPitchDescriptor(params.pitch);
    if (nvPitch) nonVerbalParts.push(`Vocal pitch: ${nvPitch}`);
    if (params.customDirection) {
      nonVerbalParts.push(`Additional vocal direction: ${params.customDirection}`);
    }
    return nonVerbalParts.join(". ") + ".";
  }

  if (params.deliverySpans) {
    const { pantSpans, whisperSpans, hasStandalonePant, hasStandaloneWhisper } = params.deliverySpans;
    if (pantSpans.length > 0) {
      const quoted = pantSpans.map((s) => `"${s}"`).join(", ");
      parts.push(
        `BREATHLESS PANTING SPEECH: Deliver the following phrase(s) while genuinely out of breath and panting heavily—short gasped clauses broken by rapid audible chest inhales, strained breathy vocal cords, as if exhausted or running: ${quoted}`
      );
    } else if (hasStandalonePant) {
      parts.push(
        "BREATHLESS PANTING SPEECH: Deliver the entire line while genuinely out of breath and panting heavily—short gasped clauses broken by rapid audible chest inhales and strained breathy vocal cords"
      );
    }
    if (whisperSpans.length > 0) {
      const quoted = whisperSpans.map((s) => `"${s}"`).join(", ");
      parts.push(
        `CLOSE-MIC WHISPER: Deliver the following phrase(s) as a soft, hushed, intimate whisper right next to the microphone with airy unvoiced breathiness (secretive quiet tone, not loud): ${quoted}`
      );
    } else if (hasStandaloneWhisper) {
      parts.push(
        "CLOSE-MIC WHISPER: Deliver the entire line as a soft, hushed, intimate whisper right next to the microphone with airy unvoiced breathiness (secretive quiet tone, not loud)"
      );
    }
  }

  if (matchedFx.length > 0) {
    const fxDetails = matchedFx
      .map((tag) => `${tag} => ${VOCAL_FX_DIRECTIONS[tag]}`)
      .filter(Boolean)
      .join("; ");
    parts.push(
      `NEVER read inline tag names aloud. Perform each marker strictly as a realistic non-verbal vocal-cord sound seamlessly inside the performance: ${fxDetails}`
    );
  }

  parts.push(
    "Strictly follow any inline vocal cues such as <breath>, <gasp>, <laugh>, <sigh>, |mhm|, |yeah|, or |嗯| seamlessly and naturally."
  );

  return parts.join(". ") + ".";
}

const VOCAL_FX_DIRECTIONS: Record<string, string> = {
  "<breath>": "realistic audible intake breath and chest release",
  "<gasp>": "sharp startled inhale gasp with vocal tension",
  "<sigh>": "deep audible tired or relieved sigh and long exhalation",
  "<cough>": "realistic raw human cough (two brief natural vocal-cord cough bursts with recovery breath)",
  "<sneeze>": "sudden sharp nasal inhale followed by a natural explosive human sneeze",
  "<ahem>": "brief rough vocal-cord throat clearing ('ahem/hmm' vibration, no words)",
  "<sob>": "realistic choked crying sobs with trembling wet inhales and shaky vocal cords",
  "<wail>": "raw anguished grieving wail/howl with sustained trembling vocal-cord vibration",
  "<chuckle>": "soft amused chuckle with light breathy vocal-cord bounce",
  "<laugh>": "hearty full-bodied laugh with authentic vocal-cord bursts and laughing breaths",
  "<groan>": "sudden sharp hurt pained groan/grunt and strained breath from physical impact",
};

function normalizeVocalFxTags(text: string): string {
  return text
    .replace(/<\s*clear[_\s-]*throat\s*>/gi, "<ahem>")
    .replace(/<\s*throat[_\s-]*clear\s*>/gi, "<ahem>")
    .replace(/<\s*ahem\s*>/gi, "<ahem>")
    .replace(/<\s*pain\s*>/gi, "<groan>")
    .replace(/<\s*hurt\s*>/gi, "<groan>")
    .replace(/<\s*groan\s*>/gi, "<groan>")
    .replace(/<\s*cough\s*>/gi, "<cough>")
    .replace(/<\s*sneeze\s*>/gi, "<sneeze>")
    .replace(/<\s*sob\s*>/gi, "<sob>")
    .replace(/<\s*wail\s*>/gi, "<wail>")
    .replace(/<\s*chuckle\s*>/gi, "<chuckle>")
    .replace(/<\s*laugh(?:ter)?\s*>/gi, "<laugh>")
    .replace(/<\s*sigh\s*>/gi, "<sigh>")
    .replace(/<\s*gasp\s*>/gi, "<gasp>")
    .replace(/<\s*breath\s*>/gi, "<breath>");
}

function detectVocalFxTags(text: string): string[] {
  const found: string[] = [];
  const normalized = normalizeVocalFxTags(text);
  for (const tag of Object.keys(VOCAL_FX_DIRECTIONS)) {
    if (normalized.includes(tag)) {
      found.push(tag);
    }
  }
  return found;
}

function isPureNonVerbalText(text: string): boolean {
  const stripped = normalizeVocalFxTags(text)
    .replace(/\[(?:停顿|短停顿|长停顿|超长停顿|pause)[^\]]*\]/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[\s.,!?;:，。！？；：…—\-]+/g, "");
  return stripped.length === 0 && detectVocalFxTags(text).length > 0;
}

function extractDeliverySpans(raw: string): {
  cleanedText: string;
  pantSpans: string[];
  whisperSpans: string[];
  hasStandalonePant: boolean;
  hasStandaloneWhisper: boolean;
} {
  const pantSpans: string[] = [];
  const whisperSpans: string[] = [];

  let cleanedText = raw.replace(/<\s*pant\s*>([\s\S]*?)<\s*\/\s*pant\s*>/gi, (_m, inner: string) => {
    const trimmed = inner.trim();
    if (trimmed) pantSpans.push(stripAnchorBraces(trimmed).slice(0, 120));
    return trimmed;
  });
  cleanedText = cleanedText.replace(/<\s*whisper\s*>([\s\S]*?)<\s*\/\s*whisper\s*>/gi, (_m, inner: string) => {
    const trimmed = inner.trim();
    if (trimmed) whisperSpans.push(stripAnchorBraces(trimmed).slice(0, 120));
    return trimmed;
  });

  const hasStandalonePant = /<\s*pant\s*>/i.test(cleanedText);
  const hasStandaloneWhisper = /<\s*whisper\s*>/i.test(cleanedText);

  cleanedText = cleanedText
    .replace(/<\s*\/?\s*pant\s*>/gi, "")
    .replace(/<\s*\/?\s*whisper\s*>/gi, "");

  return { cleanedText, pantSpans, whisperSpans, hasStandalonePant, hasStandaloneWhisper };
}

function stripAnchorBraces(text: string): string {
  return text.replace(/[{｛]([^{}｛｝\r\n]{1,24})[}｝]/g, "$1");
}

function injectAutoBreaths(text: string, breathLevel: number): string {
  if (breathLevel < 2) return text;
  // Insert gentle <breath> after major sentence boundaries if not already tagged
  return text.replace(/([。！？!?])(\s*)(?![<\n|])/g, (match, punct, space) => {
    if (text.length < 30) return match;
    return `${punct} <breath>${space || " "}`;
  }).replace(/\s*<breath>\s*$/, "");
}

function parsePauseSegments(rawText: string): ParsedSegment[] {
  // Supports [停顿 0.8s], [短停顿 0.4s], [长停顿 1.5s], [超长停顿 2.5s], [pause:1.2s], [pause 1.5]
  const regex = /\[(?:停顿|短停顿|长停顿|超长停顿|pause)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(?:s|sec|秒)?\s*\]/gi;
  const segments: ParsedSegment[] = [];
  let lastIndex = 0;
  let totalPause = 0;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(rawText)) !== null) {
    const speechChunk = rawText.slice(lastIndex, match.index).trim();
    if (speechChunk) {
      segments.push({ type: "speech", text: speechChunk });
    }
    const rawSec = parseFloat(match[1]);
    const clampedSec = Math.min(
      MAX_SINGLE_PAUSE_SEC,
      Math.max(0.1, Number.isFinite(rawSec) ? rawSec : 0.6)
    );
    const remainingBudget = Math.max(0, MAX_TOTAL_PAUSE_SEC - totalPause);
    const appliedSec = Math.min(clampedSec, remainingBudget);
    if (appliedSec >= 0.1) {
      segments.push({ type: "pause", durationSec: appliedSec });
      totalPause += appliedSec;
    }
    lastIndex = regex.lastIndex;
  }

  const tail = rawText.slice(lastIndex).trim();
  if (tail) {
    segments.push({ type: "speech", text: tail });
  }

  // Merge consecutive speech or pause segments & cap speech segment count
  const normalized: ParsedSegment[] = [];
  for (const seg of segments) {
    const prev = normalized[normalized.length - 1];
    if (seg.type === "pause" && prev?.type === "pause") {
      prev.durationSec = Math.min(
        MAX_SINGLE_PAUSE_SEC,
        (prev.durationSec ?? 0) + (seg.durationSec ?? 0)
      );
    } else if (seg.type === "speech" && prev?.type === "speech") {
      prev.text = `${prev.text ?? ""} ${seg.text ?? ""}`.trim();
    } else {
      normalized.push(seg);
    }
  }

  const speechCount = normalized.filter((s) => s.type === "speech").length;
  if (speechCount > MAX_SEGMENTS) {
    // Collapse excess pause breaks cleanly into single text fallback
    return [{ type: "speech", text: rawText.replace(regex, " ... ").trim() }];
  }

  return normalized;
}

function applySoftEdges(pcm: Buffer, sampleRate = SAMPLE_RATE): Buffer {
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.008), Math.floor(pcm.length / 4));
  if (fadeSamples <= 1) return pcm;
  const out = Buffer.from(pcm);
  const totalSamples = Math.floor(out.length / BYTES_PER_SAMPLE);
  for (let i = 0; i < fadeSamples; i++) {
    const gain = i / fadeSamples;
    const startOffset = i * BYTES_PER_SAMPLE;
    const s = out.readInt16LE(startOffset);
    out.writeInt16LE(Math.round(s * gain), startOffset);

    const endOffset = (totalSamples - 1 - i) * BYTES_PER_SAMPLE;
    if (endOffset > startOffset) {
      const e = out.readInt16LE(endOffset);
      out.writeInt16LE(Math.round(e * gain), endOffset);
    }
  }
  return out;
}

function createWavBuffer(pcm: Buffer, sampleRate = SAMPLE_RATE): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function estimateWavDurationSec(wavBuffer: Buffer): number {
  if (wavBuffer.length <= 44) return 0;
  const dataBytes = wavBuffer.length - 44;
  return Number((dataBytes / (SAMPLE_RATE * BYTES_PER_SAMPLE)).toFixed(2));
}

function stripWavHeaderIfPresent(buf: Buffer): Buffer {
  if (buf.length >= 44 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WAVE") {
    return buf.subarray(44);
  }
  return buf;
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /429|500|502|503|504|overloaded|temporarily|rate limit|timeout|ECONNRESET/i.test(msg);
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && isRetryableError(err)) {
        await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function synthesizeSingleSegment(options: {
  model: string;
  text: string;
  stylePrompt: string;
  voice: string;
  language: string;
  mimeType?: "audio/l16";
}): Promise<Buffer> {
  const responseFormat = options.mimeType
    ? { type: "audio" as const, mime_type: options.mimeType, sample_rate: SAMPLE_RATE }
    : { type: "audio" as const };

  const interaction = await withRetry(() =>
    audioAi.interactions.create({
      model: options.model,
      input: [
        {
          type: "text",
          text: options.text,
          annotations: [
            {
              type: "speech_metadata",
              style: options.stylePrompt,
            },
          ],
        },
      ],
      response_format: responseFormat,
      generation_config: {
        speech_config: [
          {
            language: options.language,
            voice: options.voice,
          },
        ],
      },
      store: false,
    })
  );

  const audioData = interaction.output_audio?.data;
  if (!audioData) {
    throw new Error("EMPTY_AUDIO_RESPONSE");
  }
  return Buffer.from(audioData, "base64");
}

function parseDialogueLines(
  rawText: string,
  defaultSpeakerA: string,
  defaultSpeakerB: string
): Array<{ speaker: string; text: string }> {
  const lines = rawText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const parsed: Array<{ speaker: string; text: string }> = [];
  let toggleIndex = 0;

  for (const line of lines) {
    const match = line.match(/^([^:：]{1,16})[:：]\s*(.+)$/);
    if (match) {
      const candidate = match[1].trim();
      const content = match[2].trim();
      // Keep original speaker label normalized to A or B slots
      const slot =
        candidate === defaultSpeakerA || parsed.length === 0 || parsed[0]?.speaker === candidate
          ? defaultSpeakerA
          : candidate === defaultSpeakerB
          ? defaultSpeakerB
          : parsed.some((p) => p.speaker === defaultSpeakerA) && !parsed.some((p) => p.speaker === defaultSpeakerB)
          ? defaultSpeakerB
          : toggleIndex % 2 === 0
          ? defaultSpeakerA
          : defaultSpeakerB;
      parsed.push({ speaker: slot, text: content });
      toggleIndex++;
    } else {
      const slot = toggleIndex % 2 === 0 ? defaultSpeakerA : defaultSpeakerB;
      parsed.push({ speaker: slot, text: line });
      toggleIndex++;
    }
  }

  return parsed;
}

function formatFriendlyError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|401|403|PERMISSION_DENIED|not set/i.test(raw)) {
    return {
      status: 401,
      message: "配音服务密钥未就绪或无效，请在 Settings > Secrets 中检查配置后重试。",
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota|rate limit/i.test(raw)) {
    return {
      status: 429,
      message: "当前请求频率或额度已达上限，请稍等片刻重试，或切换为极速流畅模式。",
    };
  }
  if (/EMPTY_AUDIO_RESPONSE/i.test(raw)) {
    return {
      status: 502,
      message: "本次未能返回有效音频，请精简文本或移除异常标记后再试。",
    };
  }
  return {
    status: 500,
    message: `语音合成失败：${raw.slice(0, 180)}`,
  };
}

const app = express();
app.use(express.json({ limit: "256kb" }));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true, ttsAvailable: Boolean(process.env.GEMINI_API_KEY) });
});

app.post("/api/tts", async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "配音服务尚未配置密钥，请在 Settings > Secrets 中添加 GEMINI_API_KEY。",
      });
      return;
    }

    const body = (req.body ?? {}) as TtsRequestBody;
    const rawText = typeof body.text === "string" ? body.text.trim() : "";

    if (!rawText) {
      res.status(400).json({ error: "请输入需要配音的台词。" });
      return;
    }
    if (rawText.length > MAX_TEXT_LENGTH) {
      res.status(400).json({ error: `单次配音文案请控制在 ${MAX_TEXT_LENGTH} 字以内。` });
      return;
    }

    const requestedModel = typeof body.model === "string" ? body.model : "gemini-3.8-flash-tts";
    const requestedModelValidated = ALLOWED_MODELS.has(requestedModel) ? requestedModel : "gemini-3.8-flash-tts";
    const mode = body.mode === "dialogue" ? "dialogue" : "single";

    const dialect = sanitizeShortText(body.dialect, 140);
    const requestedLang = typeof body.language === "string" ? body.language : "auto";
    const languageMode = ALLOWED_LANGUAGES.has(requestedLang) ? requestedLang : "auto";
    const language = detectLanguageCode(rawText, languageMode, dialect);

    const requestedVoice = typeof body.voice === "string" ? body.voice : "Kore";
    const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : "Kore";

    const requestedSecondaryVoice =
      typeof body.secondaryVoice === "string" ? body.secondaryVoice : "Puck";
    const secondaryVoice = ALLOWED_VOICES.has(requestedSecondaryVoice)
      ? requestedSecondaryVoice
      : "Puck";

    const speed = clampNumber(body.speed, 0.6, 1.6, 1.0);
    const pitch = Math.round(clampNumber(body.pitch, -6, 6, 0));
    const pauseLevel = clampNumber(body.pauseLevel, 0.5, 2.2, 1.0);
    const breathLevel = Math.round(clampNumber(body.breathLevel, 0, 3, 1));
    const autoBreath = Boolean(body.autoBreath);

    const gender = sanitizeShortText(body.gender, 80);
    const age = sanitizeShortText(body.age, 80);
    const stylePreset = sanitizeShortText(body.stylePreset, 180);
    const customDirection = sanitizeShortText(body.customDirection, 320);

    const deliveryExtracted = extractDeliverySpans(rawText);
    const normalizedRaw = normalizeVocalFxTags(deliveryExtracted.cleanedText);
    const plainTextForMatch = stripAnchorBraces(normalizedRaw);
    const hasDeliveryTags =
      deliveryExtracted.pantSpans.length > 0 ||
      deliveryExtracted.whisperSpans.length > 0 ||
      deliveryExtracted.hasStandalonePant ||
      deliveryExtracted.hasStandaloneWhisper;
    const hasFxTags = detectVocalFxTags(plainTextForMatch).length > 0;
    const pureNonVerbal = isPureNonVerbalText(plainTextForMatch);
    const model = hasFxTags || hasDeliveryTags ? "gemini-3.8-flash-tts" : requestedModelValidated;

    const pronunciations: Array<{ term: string; pinyin: string }> = [];
    if (Array.isArray(body.pronunciations)) {
      for (const item of body.pronunciations.slice(0, 40)) {
        if (!item || typeof item !== "object") continue;
        const term = sanitizeShortText((item as { term?: unknown }).term, 24);
        const pinyin = sanitizeShortText((item as { pinyin?: unknown }).pinyin, 64);
        if (term && pinyin && plainTextForMatch.includes(term)) {
          pronunciations.push({ term, pinyin });
        }
      }
    }

    const anchors: Array<{ index: number; text: string; pinyin: string; context: string }> = [];
    if (Array.isArray(body.anchors)) {
      for (const item of body.anchors.slice(0, 30)) {
        if (!item || typeof item !== "object") continue;
        const rec = item as { index?: unknown; text?: unknown; pinyin?: unknown; context?: unknown };
        const text = sanitizeShortText(rec.text, 24);
        const pinyin = sanitizeShortText(rec.pinyin, 64);
        const context = sanitizeShortText(rec.context, 48);
        const index = typeof rec.index === "number" && Number.isFinite(rec.index) ? Math.max(0, Math.floor(rec.index)) : 0;
        if (text && pinyin) {
          anchors.push({ index, text, pinyin, context: context || text });
        }
      }
    }

    const stylePrompt = buildStylePrompt({
      text: plainTextForMatch,
      gender,
      age,
      dialect,
      stylePreset,
      speed,
      pitch,
      pauseLevel,
      breathLevel,
      customDirection,
      pronunciations,
      anchors,
      deliverySpans: deliveryExtracted,
    });

    // Mode 1: Dual-speaker dialogue (always uses gemini-3.8-flash-tts)
    if (mode === "dialogue") {
      const speakerA = sanitizeShortText(body.speakerAName, 16) || "A";
      const speakerB = sanitizeShortText(body.speakerBName, 16) || "B";
      const lines = parseDialogueLines(plainTextForMatch, speakerA, speakerB);
      if (lines.length === 0) {
        res.status(400).json({ error: "请输入对话台词，每行可用「角色名: 台词」格式。" });
        return;
      }

      const dialogueInput = lines.slice(0, 20).map((item) => {
        const cleanText = autoBreath ? injectAutoBreaths(item.text, breathLevel) : item.text;
        return {
          type: "text" as const,
          text: `${item.speaker}: ${cleanText}`,
          annotations: [
            {
              type: "speech_metadata" as const,
              speaker: item.speaker,
              style: stylePrompt,
            },
          ],
        };
      });

      const interaction = await withRetry(() =>
        audioAi.interactions.create({
          model: "gemini-3.8-flash-tts",
          input: dialogueInput,
          response_format: { type: "audio" },
          generation_config: {
            speech_config: {
              speakers: [
                { speaker: speakerA, voice },
                { speaker: speakerB, voice: secondaryVoice },
              ],
            },
          },
          store: false,
        })
      );

      const audioData = interaction.output_audio?.data;
      if (!audioData) {
        throw new Error("EMPTY_AUDIO_RESPONSE");
      }
      const wavBuffer = Buffer.from(audioData, "base64");
      res.json({
        audioBase64: wavBuffer.toString("base64"),
        mimeType: "audio/wav",
        durationSec: estimateWavDurationSec(wavBuffer),
        modelUsed: "gemini-3.8-flash-tts",
        segmentCount: lines.length,
        hasExplicitPauses: false,
      });
      return;
    }

    // Mode 2: Single speaker with optional exact pause stitching
    const preparedText = autoBreath && !pureNonVerbal
      ? injectAutoBreaths(plainTextForMatch, breathLevel)
      : plainTextForMatch;
    const segments = parsePauseSegments(preparedText);
    const hasExplicitPauses = segments.some((s) => s.type === "pause");

    if (!hasExplicitPauses) {
      const onlyText = segments[0]?.text ?? preparedText;
      const wavBuffer = await synthesizeSingleSegment({
        model,
        text: onlyText,
        stylePrompt,
        voice,
        language,
      });

      res.json({
        audioBase64: wavBuffer.toString("base64"),
        mimeType: "audio/wav",
        durationSec: estimateWavDurationSec(wavBuffer),
        modelUsed: model,
        segmentCount: 1,
        hasExplicitPauses: false,
      });
      return;
    }

    // Stitch multiple L16 PCM segments with exact millisecond silence padding
    const pcmParts: Buffer[] = [];
    let speechSegments = 0;

    for (const seg of segments) {
      if (seg.type === "pause") {
        const samples = Math.round((seg.durationSec ?? 0.6) * SAMPLE_RATE);
        pcmParts.push(Buffer.alloc(samples * BYTES_PER_SAMPLE));
      } else if (seg.text) {
        speechSegments++;
        const rawChunk = await synthesizeSingleSegment({
          model,
          text: seg.text,
          stylePrompt,
          voice,
          language,
          mimeType: "audio/l16",
        });
        const pcm = stripWavHeaderIfPresent(rawChunk);
        pcmParts.push(applySoftEdges(pcm));
      }
    }

    const fullPcm = Buffer.concat(pcmParts);
    const wavBuffer = createWavBuffer(fullPcm);

    res.json({
      audioBase64: wavBuffer.toString("base64"),
      mimeType: "audio/wav",
      durationSec: estimateWavDurationSec(wavBuffer),
      modelUsed: model,
      segmentCount: speechSegments,
      hasExplicitPauses: true,
    });
  } catch (err) {
    console.error("[TTS API error]", err);
    const friendly = formatFriendlyError(err);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
