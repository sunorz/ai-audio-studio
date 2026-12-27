export interface DecodedClipAudio {
  buffer: AudioBuffer;
  peaks: number[];
  duration: number;
}

export interface MixableClip {
  id: string;
  trackId: string;
  startSec: number;
  trimStartSec: number;
  trimEndSec: number;
  durationSec: number;
  volume: number;
  buffer: AudioBuffer | null;
}

export interface MixableTrack {
  id: string;
  volume: number;
  muted: boolean;
  solo: boolean;
}

export async function decodeBlobToAudio(
  blob: Blob,
  barCount = 72
): Promise<DecodedClipAudio> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const buffer = await ctx.decodeAudioData(arrayBuffer);
    const channel = buffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channel.length / barCount));
    const rawPeaks: number[] = [];

    for (let i = 0; i < barCount; i++) {
      let maxAbs = 0;
      const start = i * blockSize;
      const end = Math.min(channel.length, start + blockSize);
      for (let j = start; j < end; j++) {
        const v = Math.abs(channel[j]);
        if (v > maxAbs) maxAbs = v;
      }
      rawPeaks.push(maxAbs);
    }

    const globalMax = Math.max(...rawPeaks, 0.01);
    const peaks = rawPeaks.map((p) => Math.max(0.08, p / globalMax));
    return { buffer, peaks, duration: buffer.duration };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([out], { type: "audio/wav" });
}

export interface MixableVideoSegment {
  startSec: number;
  durationSec: number;
  buffer: AudioBuffer | null;
}

export async function renderMixedWav(options: {
  clips: MixableClip[];
  tracks: MixableTrack[];
  videoBuffer?: AudioBuffer | null;
  videoSegments?: MixableVideoSegment[];
  videoVolume?: number;
  includeVideoAudio?: boolean;
  minDurationSec?: number;
}): Promise<{ blob: Blob; durationSec: number }> {
  const {
    clips,
    tracks,
    videoBuffer = null,
    videoSegments = [],
    videoVolume = 0.25,
    includeVideoAudio = false,
    minDurationSec = 0,
  } = options;

  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const hasSolo = tracks.some((t) => t.solo);

  const activeClips = clips.filter((clip) => {
    if (!clip.buffer) return false;
    const track = trackMap.get(clip.trackId);
    if (!track) return false;
    if (hasSolo) return track.solo && !track.muted;
    return !track.muted;
  });

  const playableVideoSegments = videoSegments.filter((seg) => Boolean(seg.buffer));

  let totalDuration = minDurationSec;
  for (const clip of activeClips) {
    const playLen = Math.max(0.05, clip.trimEndSec - clip.trimStartSec);
    totalDuration = Math.max(totalDuration, clip.startSec + playLen);
  }
  if (includeVideoAudio) {
    if (playableVideoSegments.length > 0) {
      for (const seg of playableVideoSegments) {
        const segDur = seg.durationSec > 0 ? seg.durationSec : seg.buffer?.duration ?? 0;
        totalDuration = Math.max(totalDuration, seg.startSec + segDur);
      }
    } else if (videoBuffer) {
      totalDuration = Math.max(totalDuration, videoBuffer.duration);
    }
  }
  if (totalDuration <= 0) {
    throw new Error("当前时间轴上没有可导出的音频片段。");
  }

  const sampleRate = 24000;
  const hasStereoVideo =
    includeVideoAudio &&
    (playableVideoSegments.some((s) => (s.buffer?.numberOfChannels ?? 1) > 1) ||
      (videoBuffer?.numberOfChannels ?? 1) > 1);
  const channels = hasStereoVideo ? 2 : 1;
  const totalFrames = Math.ceil(totalDuration * sampleRate);
  const offline = new OfflineAudioContext(channels, totalFrames, sampleRate);

  const fadeSec = 0.01;
  if (includeVideoAudio && videoVolume > 0) {
    if (playableVideoSegments.length > 0) {
      for (const seg of playableVideoSegments) {
        if (!seg.buffer) continue;
        const safeStart = Math.max(0, seg.startSec);
        const playLen = Math.max(
          0.05,
          seg.durationSec > 0 ? Math.min(seg.durationSec, seg.buffer.duration) : seg.buffer.duration
        );
        const src = offline.createBufferSource();
        src.buffer = seg.buffer;
        const gain = offline.createGain();
        const segFade = Math.min(fadeSec, playLen / 4);
        gain.gain.setValueAtTime(0, safeStart);
        gain.gain.linearRampToValueAtTime(videoVolume, safeStart + segFade);
        gain.gain.setValueAtTime(videoVolume, Math.max(safeStart, safeStart + playLen - segFade));
        gain.gain.linearRampToValueAtTime(0, safeStart + playLen);
        src.connect(gain);
        gain.connect(offline.destination);
        src.start(safeStart, 0, playLen);
      }
    } else if (videoBuffer) {
      const src = offline.createBufferSource();
      src.buffer = videoBuffer;
      const gain = offline.createGain();
      gain.gain.value = videoVolume;
      src.connect(gain);
      gain.connect(offline.destination);
      src.start(0);
    }
  }
  for (const clip of activeClips) {
    const track = trackMap.get(clip.trackId);
    if (!track || !clip.buffer) continue;

    const safeStart = Math.max(0, clip.startSec);
    const safeTrimStart = Math.max(0, Math.min(clip.trimStartSec, clip.buffer.duration - 0.05));
    const safeTrimEnd = Math.max(safeTrimStart + 0.05, Math.min(clip.trimEndSec, clip.buffer.duration));
    const playLen = safeTrimEnd - safeTrimStart;

    const src = offline.createBufferSource();
    src.buffer = clip.buffer;

    const gain = offline.createGain();
    const targetGain = Math.max(0, Math.min(2, track.volume * clip.volume));
    gain.gain.setValueAtTime(0, safeStart);
    gain.gain.linearRampToValueAtTime(targetGain, safeStart + Math.min(fadeSec, playLen / 4));
    gain.gain.setValueAtTime(targetGain, Math.max(safeStart, safeStart + playLen - Math.min(fadeSec, playLen / 4)));
    gain.gain.linearRampToValueAtTime(0, safeStart + playLen);

    src.connect(gain);
    gain.connect(offline.destination);
    src.start(safeStart, safeTrimStart, playLen);
  }

  const rendered = await offline.startRendering();
  return {
    blob: audioBufferToWavBlob(rendered),
    durationSec: rendered.duration,
  };
}
