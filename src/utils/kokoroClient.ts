import type { VoiceId } from "../data/voiceLibrary";

export const KOKORO_MODEL_ID = "onnx-community/Kokoro-82M-v1.1-zh-ONNX";
export const KOKORO_VOICE_PATH =
  "https://huggingface.co/onnx-community/Kokoro-82M-v1.1-zh-ONNX/resolve/main/voices";

// Verified Chinese voices on onnx-community/Kokoro-82M-v1.1-zh-ONNX
export const KOKORO_VOICE_MAP = {
  Kore: "zf_001", // 清亮女声
  Zephyr: "zf_003", // 轻柔女声
  Puck: "zm_009", // 松弛男声
  Charon: "zm_010", // 低沉男声
  Fenrir: "zm_011", // 饱满男声
} as const satisfies Record<VoiceId, string>;

export interface KokoroSynthesisRequest {
  text: string;
  voice: VoiceId;
  speed: number;
  pitch: number;
  pauseLevel: number;
  onStatus?: (message: string) => void;
}

export interface KokoroSynthesisResult {
  blob: Blob;
  durationSec: number;
  segmentCount: number;
  hasExplicitPauses: boolean;
  modelUsed: "kokoro-zh";
  voiceUsed: string;
  deviceUsed: "webgpu" | "wasm";
}

interface LoadedEngine {
  tts: {
    generate: (
      text: string,
      options?: { voice?: string; speed?: number }
    ) => Promise<{ audio: Float32Array; sampling_rate: number }>;
  };
  device: "webgpu" | "wasm";
  dtype: "fp16" | "fp32";
}

type SpeechSegment =
  | { type: "speech"; text: string }
  | { type: "pause"; sec: number };

let cachedEngine: LoadedEngine | null = null;
let loadingPromise: Promise<LoadedEngine> | null = null;
let serialQueue: Promise<unknown> = Promise.resolve();

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function cleanTextForKokoro(raw: string): string {
  return raw
    // Unwrap inline polyphone anchors {字} -> 字
    .replace(/[{｛]([^{}｛｝\r\n]{1,24})[}｝]/g, "$1")
    // Unwrap backchannel markers |嗯| -> 嗯
    .replace(/\|([^|\r\n]{1,12})\|/g, "$1")
    // Remove non-verbal/delivery tags since Kokoro reads spoken text only
    .replace(/<\/?[a-zA-Z_][a-zA-Z0-9_-]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitLongSentence(text: string, maxLen = 105): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxLen) return [trimmed];

  const chunks: string[] = [];
  let rest = trimmed;
  while (rest.length > maxLen) {
    const window = rest.slice(0, maxLen + 1);
    const strongIdx = Math.max(
      window.lastIndexOf("。"),
      window.lastIndexOf("！"),
      window.lastIndexOf("？"),
      window.lastIndexOf("!"),
      window.lastIndexOf("?"),
      window.lastIndexOf("；"),
      window.lastIndexOf(";")
    );
    const softIdx = Math.max(
      window.lastIndexOf("，"),
      window.lastIndexOf(","),
      window.lastIndexOf("、"),
      window.lastIndexOf(" ")
    );
    let cut = strongIdx >= Math.floor(maxLen * 0.35) ? strongIdx + 1 : -1;
    if (cut === -1 && softIdx >= Math.floor(maxLen * 0.35)) cut = softIdx + 1;
    if (cut === -1) cut = maxLen;

    const part = rest.slice(0, cut).trim();
    if (part) chunks.push(part);
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

function parsePauseSegments(rawText: string, pauseLevel: number): {
  segments: SpeechSegment[];
  hasExplicitPauses: boolean;
} {
  const pauseRegex = /\[(?:停顿|短停顿|长停顿|超长停顿|pause)\s*([0-9]+(?:\.[0-9]+)?)\s*s?\]/gi;
  const segments: SpeechSegment[] = [];
  let hasExplicitPauses = false;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushSpeechChunks = (chunk: string) => {
    const cleaned = cleanTextForKokoro(chunk);
    if (!cleaned) return;
    for (const part of splitLongSentence(cleaned)) {
      if (part) segments.push({ type: "speech", text: part });
    }
  };

  while ((match = pauseRegex.exec(rawText)) !== null) {
    if (match.index > lastIndex) {
      pushSpeechChunks(rawText.slice(lastIndex, match.index));
    }
    const rawSec = Number.parseFloat(match[1]);
    if (Number.isFinite(rawSec) && rawSec > 0) {
      hasExplicitPauses = true;
      const scaled = clamp(rawSec * clamp(pauseLevel || 1, 0.5, 2.0), 0.15, 4.5);
      segments.push({ type: "pause", sec: scaled });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < rawText.length) {
    pushSpeechChunks(rawText.slice(lastIndex));
  }

  return { segments, hasExplicitPauses };
}

function applyEdgeFade(samples: Float32Array, sampleRate: number, fadeMs = 8): Float32Array {
  const fadeSamples = Math.min(Math.floor((sampleRate * fadeMs) / 1000), Math.floor(samples.length / 4));
  if (fadeSamples <= 0) return samples;
  const out = new Float32Array(samples);
  for (let i = 0; i < fadeSamples; i++) {
    const gain = i / fadeSamples;
    out[i] *= gain;
    out[out.length - 1 - i] *= gain;
  }
  return out;
}

function resamplePitch(samples: Float32Array, ratio: number): Float32Array {
  if (!Number.isFinite(ratio) || Math.abs(ratio - 1) < 0.005 || samples.length < 4) {
    return samples;
  }
  const outLen = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outLen);
  const maxIndex = samples.length - 1;
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = samples[Math.min(idx, maxIndex)];
    const s1 = samples[Math.min(idx + 1, maxIndex)];
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

function concatFloat32(arrays: Float32Array[]): Float32Array {
  const total = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const merged = new Float32Array(total);
  let offset = 0;
  for (const arr of arrays) {
    merged.set(arr, offset);
    offset += arr.length;
  }
  return merged;
}

function encodeMonoWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const raw = samples[i];
    const s = Number.isFinite(raw) ? clamp(raw, -1, 1) : 0;
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

function inspectAndSanitizePcm(samples: Float32Array): { pcm: Float32Array; peak: number; hadInvalid: boolean } {
  let peak = 0;
  let hadInvalid = false;
  let out: Float32Array | null = null;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    if (!Number.isFinite(v)) {
      hadInvalid = true;
      if (!out) out = new Float32Array(samples);
      out[i] = 0;
    } else {
      const abs = Math.abs(v);
      if (abs > peak) peak = abs;
    }
  }
  return { pcm: out ?? samples, peak, hadInvalid };
}

async function detectWebGPUAvailable(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) return false;
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
    if (!gpu) return false;
    const adapter = await gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function loadKokoroEngine(
  onStatus?: (message: string) => void,
  forceWasmFp32 = false
): Promise<LoadedEngine> {
  if (!forceWasmFp32 && cachedEngine) return cachedEngine;
  if (!forceWasmFp32 && loadingPromise) return loadingPromise;

  const runner = (async (): Promise<LoadedEngine> => {
    onStatus?.("正在初始化浏览器端开源语音引擎…");
    const mod = await import("@uzen/kokoro-js");
    const { KokoroTTS, env } = mod;

    // Never request model files from our Express server; fetch online straight from Hugging Face CDN.
    env.allowLocalModels = false;

    const progressMap = new Map<string, { loaded: number; total: number }>();
    let lastEmitAt = 0;
    let lastPct = -1;

    const progressCallback = (info: {
      status?: string;
      file?: string;
      loaded?: number;
      total?: number;
      progress?: number;
    }) => {
      if (!onStatus) return;
      if (info.status === "progress" || info.status === "download") {
        const key = info.file || "model";
        if (typeof info.loaded === "number" && typeof info.total === "number" && info.total > 0) {
          progressMap.set(key, { loaded: info.loaded, total: info.total });
        }
        let sumLoaded = 0;
        let sumTotal = 0;
        for (const item of progressMap.values()) {
          sumLoaded += item.loaded;
          sumTotal += item.total;
        }
        const pct =
          sumTotal > 0
            ? Math.min(99, Math.round((sumLoaded / sumTotal) * 100))
            : typeof info.progress === "number"
              ? Math.min(99, Math.round(info.progress))
              : -1;
        const now = Date.now();
        if (pct >= 0 && (pct !== lastPct || now - lastEmitAt > 250)) {
          lastPct = pct;
          lastEmitAt = now;
          const totalMb = sumTotal > 0 ? ` / ${(sumTotal / 1024 / 1024).toFixed(0)}MB` : "";
          const loadedMb = sumLoaded > 0 ? `${(sumLoaded / 1024 / 1024).toFixed(0)}MB` : "";
          const sizeHint = loadedMb ? `（${loadedMb}${totalMb}）` : "";
          onStatus(
            `首次使用正在从 Hugging Face 在线加载开源模型 ${pct}%${sizeHint}，仅缓存在浏览器，不占服务器…`
          );
        } else if (pct < 0 && now - lastEmitAt > 500) {
          lastEmitAt = now;
          onStatus("首次使用正在从 Hugging Face 在线加载开源语音模型，仅缓存在浏览器…");
        }
      } else if (info.status === "ready") {
        onStatus("开源语音模型加载完成，正在合成…");
      }
    };

    const hasWebGPU = forceWasmFp32 ? false : await detectWebGPUAvailable();
    const candidates: Array<{ device: "webgpu" | "wasm"; dtype: "fp16" | "fp32" }> = forceWasmFp32
      ? [{ device: "wasm", dtype: "fp32" }]
      : hasWebGPU
        ? [
            { device: "webgpu", dtype: "fp16" },
            { device: "wasm", dtype: "fp32" },
          ]
        : [
            { device: "wasm", dtype: "fp32" },
            { device: "wasm", dtype: "fp16" },
          ];

    let lastError: unknown = null;
    for (const candidate of candidates) {
      try {
        onStatus?.(
          candidate.device === "webgpu"
            ? "首次使用正在从 Hugging Face 在线加载 Kokoro 中文模型（WebGPU 加速 · 零 Token）…"
            : candidate.dtype === "fp32"
              ? "正在加载 Kokoro 中文模型高兼容版（浏览器 WASM FP32 · 零 Token）…"
              : "首次使用正在从 Hugging Face 在线加载 Kokoro 中文模型（浏览器 WASM · 零 Token）…"
        );
        const tts = await KokoroTTS.from_pretrained(KOKORO_MODEL_ID, {
          dtype: candidate.dtype,
          device: candidate.device,
          voicePath: KOKORO_VOICE_PATH,
          progress_callback: progressCallback as never,
        });
        const loaded: LoadedEngine = {
          tts: tts as unknown as LoadedEngine["tts"],
          device: candidate.device,
          dtype: candidate.dtype,
        };
        cachedEngine = loaded;
        return loaded;
      } catch (err) {
        lastError = err;
        progressMap.clear();
        lastPct = -1;
      }
    }

    throw new Error(
      `开源模型在线加载失败，请确认网络可访问 Hugging Face 或切换「拟真声效」引擎。（${
        lastError instanceof Error ? lastError.message : "未知错误"
      }）`
    );
  })().catch((err) => {
    if (!forceWasmFp32) loadingPromise = null;
    throw err;
  });

  if (!forceWasmFp32) {
    loadingPromise = runner;
  }
  return runner;
}

export function isKokoroModelReady(): boolean {
  return cachedEngine !== null;
}

async function runKokoroSynthesis(req: KokoroSynthesisRequest): Promise<KokoroSynthesisResult> {
  const { segments, hasExplicitPauses } = parsePauseSegments(req.text, req.pauseLevel);
  const speechCount = segments.filter((s) => s.type === "speech").length;

  if (speechCount === 0) {
    throw new Error(
      "开源模型仅支持朗读文字台词，如需咳嗽、叹气、喘气等纯声效，请点击上方「无台词声效直出」或切换「拟真声效」引擎。"
    );
  }

  let engine = await loadKokoroEngine(req.onStatus);
  const kokoroVoice = KOKORO_VOICE_MAP[req.voice] ?? "zm_009";
  const clampedPitch = clamp(Math.round(req.pitch || 0), -6, 6);
  const pitchFactor = Math.pow(2, clampedPitch / 12);
  const targetSpeed = clamp(req.speed || 1, 0.6, 1.6);
  // Compensate speaking speed so pitch resampling shifts tone while keeping duration natural
  const genSpeed = clamp(targetSpeed / pitchFactor, 0.55, 1.85);

  const synthesizePass = async (activeEngine: LoadedEngine) => {
    const chunks: Float32Array[] = [];
    let sampleRate = 24000;
    let generatedIndex = 0;
    let maxPeak = 0;
    let sawInvalid = false;

    for (const seg of segments) {
      if (seg.type === "pause") {
        chunks.push(new Float32Array(Math.max(1, Math.round(sampleRate * seg.sec))));
        continue;
      }

      generatedIndex++;
      req.onStatus?.(
        speechCount > 1
          ? `开源引擎本地合成中（${generatedIndex}/${speechCount} 段 · 零 Token）…`
          : "开源引擎本地合成中（零 Token · 浏览器运行）…"
      );

      const raw = await activeEngine.tts.generate(seg.text, {
        voice: kokoroVoice,
        speed: genSpeed,
      });
      sampleRate = raw.sampling_rate || 24000;
      const rawPcm = raw.audio instanceof Float32Array ? raw.audio : new Float32Array(raw.audio);
      const checked = inspectAndSanitizePcm(rawPcm);
      if (checked.peak > maxPeak) maxPeak = checked.peak;
      if (checked.hadInvalid) sawInvalid = true;
      const pitched = clampedPitch !== 0 ? resamplePitch(checked.pcm, pitchFactor) : checked.pcm;
      chunks.push(applyEdgeFade(pitched, sampleRate, 8));
    }

    return { merged: concatFloat32(chunks), sampleRate, maxPeak, sawInvalid };
  };

  let pass = await synthesizePass(engine);

  // Some WebGPU/WASM fp16 backends output NaN or all-zero silence; auto-retry cleanly with WASM fp32
  if ((pass.maxPeak < 0.001 || pass.sawInvalid) && engine.dtype === "fp16") {
    req.onStatus?.("检测到当前显卡半精度模式输出异常静音，正在自动切换高兼容 FP32 模式重合成…");
    cachedEngine = null;
    loadingPromise = null;
    engine = await loadKokoroEngine(req.onStatus, true);
    pass = await synthesizePass(engine);
  }

  if (pass.maxPeak < 0.0005) {
    throw new Error(
      "开源模型本次未输出有效声音波形，请重新点击生成，或尝试切换为「拟真声效」引擎。"
    );
  }

  const blob = encodeMonoWavBlob(pass.merged, pass.sampleRate);
  const durationSec = pass.merged.length / pass.sampleRate;

  return {
    blob,
    durationSec,
    segmentCount: speechCount,
    hasExplicitPauses,
    modelUsed: "kokoro-zh",
    voiceUsed: kokoroVoice,
    deviceUsed: engine.device,
  };
}

export function synthesizeWithKokoro(req: KokoroSynthesisRequest): Promise<KokoroSynthesisResult> {
  // Serialize inference calls so WASM/WebGPU session never runs overlapping generates
  const next = serialQueue.then(() => runKokoroSynthesis(req), () => runKokoroSynthesis(req));
  serialQueue = next.catch(() => {});
  return next;
}
