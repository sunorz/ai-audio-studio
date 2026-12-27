import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import {
  BASE_VOICES,
  DEFAULT_SETTINGS,
  DIALECT_OPTIONS,
  extractInlineAnchors,
  NON_VERBAL_FX,
  PERFORMANCE_CUES,
  SAMPLE_SCRIPTS,
  TRACK_COLORS,
  type CharacterTrack,
  type InlineAnchor,
  type NonVerbalFxPreset,
  type PronunciationRule,
  type TimelineClip,
  type VoiceId,
  type VoicePersonaPreset,
  type VoiceSettingsState,
} from "./data/voiceLibrary";
import {
  base64ToWavBlob,
  deleteAudioBlob,
  getAudioBlob,
  loadHistoryMeta,
  saveAudioBlob,
  saveHistoryMeta,
  type HistoryRecord,
} from "./utils/audioDb";
import { decodeBlobToAudio, renderMixedWav } from "./utils/audioMix";
import { synthesizeWithKokoro } from "./utils/kokoroClient";
import { CharacterSidebar } from "./components/CharacterSidebar";
import { PronunciationPanel } from "./components/PronunciationPanel";
import { TimelineEditor } from "./components/TimelineEditor";
import { VoiceLibraryView } from "./components/VoiceLibraryView";
import { HistoryView } from "./components/HistoryView";

type ActiveTab = "studio" | "library" | "history";

const PRONUNCIATION_STORAGE_KEY = "shengyun_pronunciations_v1";
const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2];

const INITIAL_TRACKS: CharacterTrack[] = [
  {
    id: "track-linchen",
    name: "林晨",
    color: TRACK_COLORS[0],
    volume: 1,
    muted: false,
    solo: false,
    settings: {
      ...DEFAULT_SETTINGS,
      voice: "Puck",
      gender: "natural male voice",
      dialect: "Standard Mainland Mandarin Chinese (普通话)",
      stylePreset: "Natural everyday storytelling, relaxed and genuine",
    },
  },
  {
    id: "track-xiaoyu",
    name: "小雨",
    color: TRACK_COLORS[1],
    volume: 1,
    muted: false,
    solo: false,
    settings: {
      ...DEFAULT_SETTINGS,
      voice: "Kore",
      gender: "warm female voice",
      dialect: "Standard Mainland Mandarin Chinese (普通话)",
      stylePreset: "Lively casual chat with authentic conversational rhythm",
    },
  },
];

function loadSavedPronunciations(): PronunciationRule[] {
  try {
    const raw = localStorage.getItem(PRONUNCIATION_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("studio");

  // Multi-track character state
  const [tracks, setTracks] = useState<CharacterTrack[]>(INITIAL_TRACKS);
  const [activeTrackId, setActiveTrackId] = useState<string>(INITIAL_TRACKS[0].id);
  const [clips, setClips] = useState<TimelineClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);

  // Script & pronunciation state
  const [initialSample] = useState(
    () => SAMPLE_SCRIPTS[Math.floor(Math.random() * SAMPLE_SCRIPTS.length)]
  );
  const [activeSampleId, setActiveSampleId] = useState<string>(initialSample.id);
  const [scriptText, setScriptText] = useState<string>(initialSample.text);
  const [pronunciations, setPronunciations] = useState<PronunciationRule[]>(() =>
    loadSavedPronunciations()
  );
  const [anchorPinyins, setAnchorPinyins] = useState<Record<string, string>>({});

  // Local video preview state (100% browser-local, never uploaded)
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState("");
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoVolume, setVideoVolume] = useState(0.25);
  const [videoMuted, setVideoMuted] = useState(false);
  const [includeVideoInExport, setIncludeVideoInExport] = useState(false);
  const [videoExpanded, setVideoExpanded] = useState(true);
  const [isDraggingVideo, setIsDraggingVideo] = useState(false);
  const [canIncludeVideoAudio, setCanIncludeVideoAudio] = useState(false);

  // Transport & playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  // Generation & export state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingStatus, setGeneratingStatus] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // History & library preview state
  const [history, setHistory] = useState<HistoryRecord[]>(() => loadHistoryMeta());
  const [playingHistoryId, setPlayingHistoryId] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [playingPreviewId, setPlayingPreviewId] = useState<string | null>(null);

  // Refs for audio engine & cleanup
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoAudioBufferRef = useRef<AudioBuffer | null>(null);
  const clipBuffersRef = useRef<Map<string, AudioBuffer>>(new Map());
  const clipsRef = useRef<TimelineClip[]>(clips);
  const tracksRef = useRef<CharacterTrack[]>(tracks);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const rafRef = useRef<number | null>(null);
  const playStartCtxTimeRef = useRef(0);
  const playStartOffsetRef = useRef(0);

  const tempAudioRef = useRef<HTMLAudioElement | null>(null);
  const tempAudioUrlRef = useRef<string | null>(null);

  clipsRef.current = clips;
  tracksRef.current = tracks;

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === activeTrackId) ?? tracks[0],
    [tracks, activeTrackId]
  );

  useEffect(() => {
    try {
      localStorage.setItem(PRONUNCIATION_STORAGE_KEY, JSON.stringify(pronunciations));
    } catch {
      // Ignore storage errors
    }
  }, [pronunciations]);

  // Stop multi-track playback helper
  const stopTimelinePlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Already stopped
      }
    }
    activeSourcesRef.current = [];
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    setIsPlaying(false);
  }, []);

  const stopTempAudio = useCallback(() => {
    if (tempAudioRef.current) {
      tempAudioRef.current.pause();
      tempAudioRef.current = null;
    }
    if (tempAudioUrlRef.current) {
      URL.revokeObjectURL(tempAudioUrlRef.current);
      tempAudioUrlRef.current = null;
    }
    setPlayingPreviewId(null);
    setPlayingHistoryId(null);
  }, []);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      stopTimelinePlayback();
      stopTempAudio();
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      for (const c of clipsRef.current) {
        URL.revokeObjectURL(c.audioUrl);
      }
      audioCtxRef.current?.close().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep local video element volume/rate synced
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = videoVolume;
    v.muted = videoMuted;
    v.playbackRate = playbackRate;
    const pv = v as HTMLVideoElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean };
    if ("preservesPitch" in pv) pv.preservesPitch = true;
    if ("webkitPreservesPitch" in pv) pv.webkitPreservesPitch = true;
  }, [videoVolume, videoMuted, playbackRate, videoUrl]);

  const showNotice = useCallback((text: string) => {
    setNoticeMsg(text);
    window.setTimeout(() => {
      setNoticeMsg((curr) => (curr === text ? null : curr));
    }, 3200);
  }, []);

  const getTotalTimelineEnd = useCallback(() => {
    let maxEnd = videoDuration || 0;
    for (const c of clipsRef.current) {
      const end = c.startSec + Math.max(0.05, c.trimEndSec - c.trimStartSec);
      if (end > maxEnd) maxEnd = end;
    }
    return maxEnd;
  }, [videoDuration]);

  const startTimelinePlayback = useCallback(
    async (fromSec: number) => {
      stopTempAudio();
      stopTimelinePlayback();

      const totalEnd = getTotalTimelineEnd();
      const startAt = totalEnd > 0 && fromSec >= totalEnd - 0.05 ? 0 : Math.max(0, fromSec);

      let ctx = audioCtxRef.current;
      if (!ctx || ctx.state === "closed") {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx = new AudioCtx();
        audioCtxRef.current = ctx;
      }
      if (ctx.state === "suspended") {
        await ctx.resume();
      }

      const currentTracks = tracksRef.current;
      const trackMap = new Map(currentTracks.map((t) => [t.id, t]));
      const hasSolo = currentTracks.some((t) => t.solo);
      const now = ctx.currentTime + 0.02;
      const scheduledSources: AudioBufferSourceNode[] = [];

      for (const clip of clipsRef.current) {
        const track = trackMap.get(clip.trackId);
        if (!track) continue;
        const audible = hasSolo ? track.solo && !track.muted : !track.muted;
        if (!audible) continue;

        const buffer = clipBuffersRef.current.get(clip.id);
        if (!buffer) continue;

        const clipPlayLen = Math.max(0.05, clip.trimEndSec - clip.trimStartSec);
        const clipEnd = clip.startSec + clipPlayLen;
        if (clipEnd <= startAt) continue;

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = playbackRate;

        const gain = ctx.createGain();
        gain.gain.value = Math.max(0, Math.min(2, track.volume * clip.volume));

        source.connect(gain);
        gain.connect(ctx.destination);

        if (clip.startSec >= startAt) {
          const delaySec = (clip.startSec - startAt) / playbackRate;
          source.start(now + delaySec, clip.trimStartSec, clipPlayLen);
        } else {
          const elapsed = startAt - clip.startSec;
          const remain = Math.max(0.05, clipPlayLen - elapsed);
          source.start(now, clip.trimStartSec + elapsed, remain);
        }
        scheduledSources.push(source);
      }

      activeSourcesRef.current = scheduledSources;
      playStartCtxTimeRef.current = now;
      playStartOffsetRef.current = startAt;
      setPlayheadSec(startAt);
      setIsPlaying(true);

      const v = videoRef.current;
      if (v && videoUrl) {
        if (startAt < (videoDuration || Number.POSITIVE_INFINITY)) {
          v.currentTime = startAt;
          v.playbackRate = playbackRate;
          v.play().catch(() => {});
        }
      }

      const tick = () => {
        if (!audioCtxRef.current) return;
        const elapsed = (audioCtxRef.current.currentTime - playStartCtxTimeRef.current) * playbackRate;
        const nextPos = Math.max(0, playStartOffsetRef.current + elapsed);
        const endLimit = getTotalTimelineEnd();

        if (endLimit > 0 && nextPos >= endLimit) {
          setPlayheadSec(endLimit);
          stopTimelinePlayback();
          return;
        }
        setPlayheadSec(nextPos);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [getTotalTimelineEnd, playbackRate, stopTempAudio, stopTimelinePlayback, videoDuration, videoUrl]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      stopTimelinePlayback();
    } else {
      startTimelinePlayback(playheadSec);
    }
  }, [isPlaying, playheadSec, startTimelinePlayback, stopTimelinePlayback]);

  const handleSeek = useCallback(
    (timeSec: number) => {
      const clamped = Math.max(0, timeSec);
      setPlayheadSec(clamped);
      if (videoRef.current && videoUrl) {
        videoRef.current.currentTime = Math.min(clamped, videoDuration || clamped);
      }
      if (isPlaying) {
        startTimelinePlayback(clamped);
      }
    },
    [isPlaying, startTimelinePlayback, videoDuration, videoUrl]
  );

  const handleRestart = useCallback(() => {
    handleSeek(0);
  }, [handleSeek]);

  const handleCycleRate = useCallback(() => {
    const idx = PLAYBACK_RATES.indexOf(playbackRate);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(next);
    if (isPlaying) {
      stopTimelinePlayback();
    }
  }, [isPlaying, playbackRate, stopTimelinePlayback]);

  // Track CRUD
  const handleAddTrack = useCallback(
    (options?: { name?: string; pitch?: number; speed?: number }) => {
      const idx = tracks.length;
      const presetVoiceOrder: VoiceId[] = ["Charon", "Zephyr", "Fenrir", "Kore", "Puck"];
      const resolvedName = options?.name?.trim().slice(0, 16) || `角色 ${idx + 1}`;
      const newTrack: CharacterTrack = {
        id: `track-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: resolvedName,
        color: TRACK_COLORS[idx % TRACK_COLORS.length],
        volume: 1,
        muted: false,
        solo: false,
        settings: {
          ...DEFAULT_SETTINGS,
          voice: presetVoiceOrder[idx % presetVoiceOrder.length],
          dialect: "Standard Mainland Mandarin Chinese (普通话)",
          pitch: typeof options?.pitch === "number" ? options.pitch : DEFAULT_SETTINGS.pitch,
          speed: typeof options?.speed === "number" ? options.speed : DEFAULT_SETTINGS.speed,
        },
      };
      setTracks((prev) => [...prev, newTrack]);
      setActiveTrackId(newTrack.id);
      showNotice(`已新建角色轨道「${newTrack.name}」`);
    },
    [tracks.length, showNotice]
  );

  const handleRenameTrack = useCallback((id: string, name: string) => {
    setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, name } : t)));
  }, []);

  const handleDeleteTrack = useCallback(
    (id: string) => {
      if (tracks.length <= 1) return;
      stopTimelinePlayback();
      const removedClips = clips.filter((c) => c.trackId === id);
      for (const c of removedClips) {
        URL.revokeObjectURL(c.audioUrl);
        clipBuffersRef.current.delete(c.id);
      }
      const nextTracks = tracks.filter((t) => t.id !== id);
      setTracks(nextTracks);
      setClips((prev) => prev.filter((c) => c.trackId !== id));
      if (activeTrackId === id) {
        setActiveTrackId(nextTracks[0].id);
      }
      if (selectedClipId && removedClips.some((c) => c.id === selectedClipId)) {
        setSelectedClipId(null);
      }
    },
    [activeTrackId, clips, selectedClipId, stopTimelinePlayback, tracks]
  );

  const handleUpdateTrackSettings = useCallback(
    (id: string, patch: Partial<VoiceSettingsState>) => {
      setTracks((prev) =>
        prev.map((t) =>
          t.id === id ? { ...t, settings: { ...t.settings, ...patch } } : t
        )
      );
    },
    []
  );

  const handleUpdateTrackMix = useCallback(
    (id: string, patch: Partial<Pick<CharacterTrack, "volume" | "muted" | "solo">>) => {
      setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    },
    []
  );

  const handleUpdateClip = useCallback((clipId: string, patch: Partial<TimelineClip>) => {
    setClips((prev) => prev.map((c) => (c.id === clipId ? { ...c, ...patch } : c)));
  }, []);

  const handleDeleteClip = useCallback(
    (clipId: string) => {
      stopTimelinePlayback();
      const target = clips.find((c) => c.id === clipId);
      if (target) URL.revokeObjectURL(target.audioUrl);
      clipBuffersRef.current.delete(clipId);
      setClips((prev) => prev.filter((c) => c.id !== clipId));
      if (selectedClipId === clipId) setSelectedClipId(null);
    },
    [clips, selectedClipId, stopTimelinePlayback]
  );

  const handleSelectClip = useCallback((clip: TimelineClip) => {
    setSelectedClipId(clip.id);
    setActiveTrackId(clip.trackId);
    setScriptText(clip.text);
    setAnchorPinyins(clip.anchorPinyins ?? {});
  }, []);

  // Local video import (zero server upload)
  const loadLocalVideoFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("video/")) return;
    stopTimelinePlayback();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);
    setVideoUrl(nextUrl);
    setVideoName(file.name);
    setVideoDuration(0);
    setPlayheadSec(0);
    setVideoExpanded(true);
    videoAudioBufferRef.current = null;
    setCanIncludeVideoAudio(false);
    setIncludeVideoInExport(false);

    // Best-effort local audio decoding so user can optionally mix original video sound on export
    try {
      const arrayBuffer = await file.arrayBuffer();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      try {
        const decoded = await ctx.decodeAudioData(arrayBuffer);
        videoAudioBufferRef.current = decoded;
        setCanIncludeVideoAudio(true);
      } finally {
        await ctx.close().catch(() => {});
      }
    } catch {
      // Browser could not decode video audio stream directly; preview playback still works cleanly
      setCanIncludeVideoAudio(false);
    }
  };

  const removeVideo = () => {
    stopTimelinePlayback();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(null);
    setVideoName("");
    setVideoDuration(0);
    videoAudioBufferRef.current = null;
    setCanIncludeVideoAudio(false);
    setIncludeVideoInExport(false);
  };

  // Script editing helpers
  const insertCueAtCursor = (insertText: string) => {
    const el = textareaRef.current;
    if (!el) {
      setScriptText((prev) => `${prev}${insertText}`);
      return;
    }
    const start = el.selectionStart ?? scriptText.length;
    const end = el.selectionEnd ?? scriptText.length;
    const next = `${scriptText.slice(0, start)}${insertText}${scriptText.slice(end)}`;
    setScriptText(next);
    requestAnimationFrame(() => {
      el.focus();
      const caret = start + insertText.length;
      el.setSelectionRange(caret, caret);
    });
  };

  const wrapSelectionWithTag = (openTag: string, closeTag: string) => {
    const el = textareaRef.current;
    if (!el) {
      setScriptText((prev) => `${prev}${openTag}${closeTag}`);
      return;
    }
    const start = el.selectionStart ?? scriptText.length;
    const end = el.selectionEnd ?? scriptText.length;
    const selected = scriptText.slice(start, end);
    const wrapped = `${openTag}${selected}${closeTag}`;
    const next = `${scriptText.slice(0, start)}${wrapped}${scriptText.slice(end)}`;
    setScriptText(next);
    requestAnimationFrame(() => {
      el.focus();
      if (selected) {
        el.setSelectionRange(start, start + wrapped.length);
      } else {
        el.setSelectionRange(start + openTag.length, start + openTag.length);
      }
    });
  };

  const wrapSelectionWithAnchor = () => wrapSelectionWithTag("{", "}");

  const handleChangeAnchorPinyin = useCallback((anchorKey: string, pinyin: string) => {
    setAnchorPinyins((prev) => {
      if (!pinyin) {
        const next = { ...prev };
        delete next[anchorKey];
        return next;
      }
      return { ...prev, [anchorKey]: pinyin };
    });
  }, []);

  const handleLocateAnchor = useCallback((anchor: InlineAnchor) => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(anchor.matchStart, anchor.matchEnd);
  }, []);

  const pickRandomSample = useCallback(
    (filterMode?: "single" | "dialogue") => {
      const pool = filterMode
        ? SAMPLE_SCRIPTS.filter((s) => s.mode === filterMode)
        : SAMPLE_SCRIPTS;
      const candidates = pool.length > 1 ? pool.filter((s) => s.id !== activeSampleId) : pool;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? SAMPLE_SCRIPTS[0];
      setActiveSampleId(chosen.id);
      setScriptText(chosen.text);
      setAnchorPinyins({});
      showNotice(`已随机切换示例：「${chosen.label}」`);
    },
    [activeSampleId, showNotice]
  );

  // Core single-clip synthesizer (browser-online Kokoro by default, optional Gemini TTS for FX/dialects)
  const synthesizeClipForTrack = useCallback(
    async (
      track: CharacterTrack,
      text: string,
      clipAnchors: Record<string, string>,
      startSec: number,
      replaceClipId?: string,
      onStatus?: (message: string) => void
    ): Promise<TimelineClip> => {
      let wavBlob: Blob;
      let modelUsed: string = track.settings.model;
      let hasExplicitPauses = false;
      let segmentCount = 1;

      if (track.settings.model === "kokoro-zh") {
        const result = await synthesizeWithKokoro({
          text,
          voice: track.settings.voice,
          speed: track.settings.speed,
          pitch: track.settings.pitch ?? 0,
          pauseLevel: track.settings.pauseLevel,
          onStatus,
        });
        wavBlob = result.blob;
        modelUsed = result.modelUsed;
        hasExplicitPauses = result.hasExplicitPauses;
        segmentCount = result.segmentCount;
      } else {
        const response = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            model: track.settings.model,
            mode: "single",
            language: track.settings.language,
            voice: track.settings.voice,
            gender: track.settings.gender,
            age: track.settings.age,
            dialect: track.settings.dialect,
            stylePreset: track.settings.stylePreset,
            speed: track.settings.speed,
            pitch: track.settings.pitch ?? 0,
            pauseLevel: track.settings.pauseLevel,
            breathLevel: track.settings.breathLevel,
            autoBreath: track.settings.autoBreath,
            customDirection: track.settings.customDirection,
            pronunciations: pronunciations.map((r) => ({ term: r.term, pinyin: r.pinyin })),
            anchors: extractInlineAnchors(text)
              .map((a) => ({
                index: a.index,
                text: a.text,
                pinyin: (clipAnchors[a.key] ?? "").trim(),
                context: `${a.before}[${a.text}]${a.after}`,
              }))
              .filter((a) => Boolean(a.pinyin)),
          }),
        });

        const contentType = response.headers.get("content-type") || "";
        const payload = contentType.includes("application/json")
          ? await response.json().catch(() => ({}))
          : {};
        if (response.status === 404 || response.status === 405 || !contentType.includes("application/json")) {
          throw new Error(
            "当前为静态网页环境（如 GitHub Pages），未启用后端配音服务。请将合成引擎切换为「开源免Token」在浏览器内直接生成。"
          );
        }
        if (!response.ok || !payload.audioBase64) {
          throw new Error(payload.error || "语音合成失败，请稍后重试。");
        }

        wavBlob = base64ToWavBlob(payload.audioBase64, payload.mimeType || "audio/wav");
        modelUsed = payload.modelUsed || track.settings.model;
        hasExplicitPauses = Boolean(payload.hasExplicitPauses);
        segmentCount = Number(payload.segmentCount) || 1;
      }

      const decoded = await decodeBlobToAudio(wavBlob, 76);
      const audioUrl = URL.createObjectURL(wavBlob);
      const clipId = replaceClipId ?? `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      clipBuffersRef.current.set(clipId, decoded.buffer);

      const newClip: TimelineClip = {
        id: clipId,
        trackId: track.id,
        text,
        startSec: Number(Math.max(0, startSec).toFixed(2)),
        trimStartSec: 0,
        trimEndSec: Number(decoded.duration.toFixed(2)),
        durationSec: Number(decoded.duration.toFixed(2)),
        volume: 1,
        peaks: decoded.peaks,
        audioUrl,
        audioBlob: wavBlob,
        modelUsed,
        hasExplicitPauses,
        anchorPinyins: { ...clipAnchors },
        createdAt: Date.now(),
      };

      // Persist copy to local history
      const dialectLabel =
        modelUsed === "kokoro-zh"
          ? "开源中文（免Token）"
          : DIALECT_OPTIONS.find((opt) => opt.value === track.settings.dialect)?.label ?? "标准口音";
      const baseVoiceLabel =
        BASE_VOICES.find((v) => v.id === track.settings.voice)?.name ?? "默认音色";
      const record: HistoryRecord = {
        id: `dub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
        text,
        durationSec: Number(decoded.duration.toFixed(2)),
        modelUsed: newClip.modelUsed,
        segmentCount,
        hasExplicitPauses: newClip.hasExplicitPauses,
        voiceLabel: `${track.name} · ${baseVoiceLabel}`,
        dialectLabel,
        settings: { ...track.settings },
      };
      setHistory((prev) => {
        const next = [record, ...prev].slice(0, 30);
        saveHistoryMeta(next);
        return next;
      });
      await saveAudioBlob(record.id, wavBlob);

      return newClip;
    },
    [pronunciations]
  );

  // Add clip onto active character track
  const handleGenerateSingle = useCallback(async () => {
    const trimmed = scriptText.trim();
    if (!trimmed) {
      setErrorMsg("请先输入需要配音的台词。");
      return;
    }
    if (!activeTrack) return;

    stopTempAudio();
    stopTimelinePlayback();
    setErrorMsg(null);
    setIsGenerating(true);
    setGeneratingStatus(`正在为「${activeTrack.name}」合成音轨片段…`);

    try {
      // Place after the last clip on the timeline (or at playhead if empty)
      let insertAt = 0;
      for (const c of clipsRef.current) {
        if (c.trackId === activeTrack.id) {
          insertAt = Math.max(insertAt, c.startSec + (c.trimEndSec - c.trimStartSec) + 0.25);
        }
      }
      if (insertAt === 0 && playheadSec > 0) {
        insertAt = playheadSec;
      }

      const clip = await synthesizeClipForTrack(
        activeTrack,
        trimmed,
        anchorPinyins,
        insertAt,
        undefined,
        (msg) => setGeneratingStatus(msg)
      );
      setClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      showNotice(
        clip.modelUsed === "kokoro-zh"
          ? `已使用开源免 Token 模型添加到「${activeTrack.name}」轨道`
          : `已添加到「${activeTrack.name}」轨道，可直接拖拽调整起点与终点`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "生成配音时发生未知错误。");
    } finally {
      setIsGenerating(false);
      setGeneratingStatus(null);
    }
  }, [activeTrack, anchorPinyins, playheadSec, scriptText, showNotice, stopTempAudio, stopTimelinePlayback, synthesizeClipForTrack]);

  // One-click standalone wordless vocalization clip onto active character track
  const handleGenerateStandaloneFx = useCallback(
    async (fx: NonVerbalFxPreset) => {
      if (!activeTrack) return;
      stopTempAudio();
      stopTimelinePlayback();
      setErrorMsg(null);
      setIsGenerating(true);
      setGeneratingStatus(`正在为「${activeTrack.name}」生成无台词声效「${fx.label}」…`);

      try {
        let insertAt = playheadSec > 0 ? playheadSec : 0;
        if (insertAt === 0) {
          for (const c of clipsRef.current) {
            if (c.trackId === activeTrack.id) {
              insertAt = Math.max(insertAt, c.startSec + (c.trimEndSec - c.trimStartSec) + 0.2);
            }
          }
        }
        const fxTrack: CharacterTrack = {
          ...activeTrack,
          settings: {
            ...activeTrack.settings,
            model: "gemini-3.8-flash-tts",
            autoBreath: false,
          },
        };
        const clip = await synthesizeClipForTrack(fxTrack, fx.tag, {}, insertAt);
        setClips((prev) => [...prev, clip]);
        setSelectedClipId(clip.id);
        showNotice(`已将「${fx.label}」声效放到「${activeTrack.name}」轨道`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "声效生成失败，请稍后重试。");
      } finally {
        setIsGenerating(false);
        setGeneratingStatus(null);
      }
    },
    [activeTrack, playheadSec, showNotice, stopTempAudio, stopTimelinePlayback, synthesizeClipForTrack]
  );

  // Batch multi-speaker dialogue split -> each character gets its own track!
  const handleGenerateDialogueSplit = useCallback(async () => {
    const lines = scriptText
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setErrorMsg("请按行输入对话台词，例如：\n林晨: 欢迎回来！\n小雨: |嗯| 今天聊聊多轨配音。");
      return;
    }

    stopTempAudio();
    stopTimelinePlayback();
    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const workingTracks = [...tracksRef.current];
      const findOrCreateTrack = (name: string): CharacterTrack => {
        const cleanName = name.trim().slice(0, 16) || "角色";
        const found = workingTracks.find((t) => t.name === cleanName);
        if (found) return found;
        const voiceOrder: VoiceId[] = ["Puck", "Kore", "Charon", "Zephyr", "Fenrir"];
        const idx = workingTracks.length;
        const created: CharacterTrack = {
          id: `track-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          name: cleanName,
          color: TRACK_COLORS[idx % TRACK_COLORS.length],
          volume: 1,
          muted: false,
          solo: false,
          settings: {
            ...DEFAULT_SETTINGS,
            voice: voiceOrder[idx % voiceOrder.length],
            dialect: "Standard Mainland Mandarin Chinese (普通话)",
          },
        };
        workingTracks.push(created);
        return created;
      };

      const parsedLines = lines.slice(0, 12).map((line, i) => {
        const m = line.match(/^([^:：]{1,16})[:：]\s*(.+)$/);
        if (m) {
          return { speakerName: m[1].trim(), text: m[2].trim() };
        }
        const fallbackTrack = workingTracks[i % workingTracks.length] ?? activeTrack;
        return { speakerName: fallbackTrack.name, text: line };
      });

      // Ensure tracks are created before synthesizing
      const resolved = parsedLines.map((item) => ({
        track: findOrCreateTrack(item.speakerName),
        text: item.text,
      }));
      setTracks(workingTracks);

      let cursorSec = clipsRef.current.reduce(
        (maxEnd, c) => Math.max(maxEnd, c.startSec + (c.trimEndSec - c.trimStartSec)),
        0
      );
      if (cursorSec > 0) cursorSec += 0.3;

      const added: TimelineClip[] = [];
      for (let i = 0; i < resolved.length; i++) {
        const item = resolved[i];
        setGeneratingStatus(`正在拆轨合成第 ${i + 1}/${resolved.length} 句（${item.track.name}）…`);
        const clip = await synthesizeClipForTrack(
          item.track,
          item.text,
          anchorPinyins,
          cursorSec,
          undefined,
          (msg) => setGeneratingStatus(`第 ${i + 1}/${resolved.length} 句（${item.track.name}）：${msg}`)
        );
        added.push(clip);
        cursorSec += clip.durationSec + 0.35;
      }

      setClips((prev) => [...prev, ...added]);
      if (added.length > 0) {
        setSelectedClipId(added[added.length - 1].id);
        setActiveTrackId(added[added.length - 1].trackId);
      }
      showNotice(`已按对话自动拆分并生成 ${added.length} 段角色音轨`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "批量拆轨生成失败。");
    } finally {
      setIsGenerating(false);
      setGeneratingStatus(null);
    }
  }, [activeTrack, anchorPinyins, scriptText, showNotice, stopTempAudio, stopTimelinePlayback, synthesizeClipForTrack]);

  // Regenerate an existing clip in place
  const handleRegenerateClip = useCallback(
    async (clip: TimelineClip) => {
      const track = tracksRef.current.find((t) => t.id === clip.trackId);
      if (!track) return;

      stopTimelinePlayback();
      setErrorMsg(null);
      setIsGenerating(true);
      setGeneratingStatus(`正在重新合成「${track.name}」的片段…`);

      try {
        const updatedText = clip.id === selectedClipId ? scriptText.trim() || clip.text : clip.text;
        const updatedAnchors = clip.id === selectedClipId ? anchorPinyins : clip.anchorPinyins;
        const oldUrl = clip.audioUrl;
        const nextClip = await synthesizeClipForTrack(
          track,
          updatedText,
          updatedAnchors,
          clip.startSec,
          clip.id,
          (msg) => setGeneratingStatus(msg)
        );
        URL.revokeObjectURL(oldUrl);
        setClips((prev) => prev.map((c) => (c.id === clip.id ? nextClip : c)));
        setSelectedClipId(nextClip.id);
        showNotice("片段已重新合成并原地替换");
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "重合成失败。");
      } finally {
        setIsGenerating(false);
        setGeneratingStatus(null);
      }
    },
    [anchorPinyins, scriptText, selectedClipId, showNotice, stopTimelinePlayback, synthesizeClipForTrack]
  );

  const handleDownloadClip = (clip: TimelineClip) => {
    const a = document.createElement("a");
    a.href = clip.audioUrl;
    const trackName = tracks.find((t) => t.id === clip.trackId)?.name || "clip";
    a.download = `${trackName}-${clip.startSec.toFixed(1)}s.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Full multi-track WAV mixdown export
  const handleExportMix = async () => {
    setErrorMsg(null);
    setIsExporting(true);
    try {
      const mixClips = clips.map((c) => ({
        ...c,
        buffer: clipBuffersRef.current.get(c.id) ?? null,
      }));
      const result = await renderMixedWav({
        clips: mixClips,
        tracks,
        videoBuffer: videoAudioBufferRef.current,
        videoVolume: videoMuted ? 0 : videoVolume,
        includeVideoAudio: includeVideoInExport && canIncludeVideoAudio,
        minDurationSec: includeVideoInExport ? videoDuration : 0,
      });

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement("a");
      a.href = url;
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      a.download = `multitrack-dub-${stamp}.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showNotice(`已导出完整合成音频（总长 ${result.durationSec.toFixed(1)} 秒）`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "导出合成音频失败。");
    } finally {
      setIsExporting(false);
    }
  };

  // Voice library handlers
  const handlePreviewPersona = async (persona: VoicePersonaPreset) => {
    if (playingPreviewId === persona.id) {
      stopTempAudio();
      return;
    }
    stopTempAudio();
    stopTimelinePlayback();
    setErrorMsg(null);
    setPreviewingId(persona.id);

    try {
      let blob: Blob;
      const preferKokoro =
        activeTrack?.settings.model === "kokoro-zh" && persona.category !== "dialect";

      if (preferKokoro) {
        setGeneratingStatus(`正在使用开源免 Token 模型生成「${persona.name}」试听…`);
        const result = await synthesizeWithKokoro({
          text: persona.previewText,
          voice: persona.settings.voice,
          speed: persona.settings.speed,
          pitch: activeTrack?.settings.pitch ?? 0,
          pauseLevel: persona.settings.pauseLevel,
          onStatus: (msg) => setGeneratingStatus(msg),
        });
        blob = result.blob;
      } else {
        const response = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: persona.previewText,
            model: "gemini-3.8-flash-tts",
            mode: "single",
            ...persona.settings,
            autoBreath: false,
            pronunciations: [],
            anchors: [],
          }),
        });
        const contentType = response.headers.get("content-type") || "";
        const payload = contentType.includes("application/json")
          ? await response.json().catch(() => ({}))
          : {};
        if (response.status === 404 || response.status === 405 || !contentType.includes("application/json")) {
          throw new Error(
            "当前为静态网页环境（如 GitHub Pages），方言试听需要后端服务；普通话音色可在「开源免Token」模式下直接试听。"
          );
        }
        if (!response.ok || !payload.audioBase64) {
          throw new Error(payload.error || "试听生成失败。");
        }
        blob = base64ToWavBlob(payload.audioBase64, payload.mimeType || "audio/wav");
      }

      const url = URL.createObjectURL(blob);
      tempAudioUrlRef.current = url;
      const audio = new Audio(url);
      tempAudioRef.current = audio;
      audio.onended = () => stopTempAudio();
      audio.onerror = () => stopTempAudio();
      setPlayingPreviewId(persona.id);
      await audio.play();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "试听失败，请稍后再试。");
    } finally {
      setPreviewingId(null);
      setGeneratingStatus(null);
    }
  };

  const handleSelectPersona = (persona: VoicePersonaPreset) => {
    stopTempAudio();
    const nextModel =
      persona.category === "dialect"
        ? "gemini-3.8-flash-tts"
        : activeTrack?.settings.model ?? "kokoro-zh";
    if (activeTrack) {
      handleUpdateTrackSettings(activeTrack.id, {
        model: nextModel,
        ...persona.settings,
      });
    }
    setScriptText(persona.previewText);
    setActiveTab("studio");
    showNotice(
      persona.category === "dialect"
        ? `已将方言音色「${persona.name}」应用到「${activeTrack?.name ?? ""}」并切换至拟真声效引擎`
        : `已将「${persona.name}」音色应用到当前角色「${activeTrack?.name ?? ""}」`
    );
  };

  // History handlers
  const handlePlayHistory = async (record: HistoryRecord) => {
    if (playingHistoryId === record.id) {
      stopTempAudio();
      return;
    }
    stopTempAudio();
    stopTimelinePlayback();
    const blob = await getAudioBlob(record.id);
    if (!blob) {
      setErrorMsg("本地浏览器未找到该条音频缓存，可以点击「载入轨道」重新生成。");
      return;
    }
    const url = URL.createObjectURL(blob);
    tempAudioUrlRef.current = url;
    const audio = new Audio(url);
    tempAudioRef.current = audio;
    audio.onended = () => stopTempAudio();
    audio.onerror = () => stopTempAudio();
    setPlayingHistoryId(record.id);
    await audio.play().catch(() => stopTempAudio());
  };

  const handleDownloadHistory = async (record: HistoryRecord) => {
    const blob = await getAudioBlob(record.id);
    if (!blob) {
      setErrorMsg("未找到本地音频文件，请先载入并重新合成。");
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `voiceover-${record.id}.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRestoreHistory = async (record: HistoryRecord) => {
    stopTempAudio();
    if (activeTrack) {
      handleUpdateTrackSettings(activeTrack.id, { ...record.settings });
    }
    setScriptText(record.text);
    const blob = await getAudioBlob(record.id);
    if (blob && activeTrack) {
      try {
        const decoded = await decodeBlobToAudio(blob, 76);
        const audioUrl = URL.createObjectURL(blob);
        const clipId = `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        clipBuffersRef.current.set(clipId, decoded.buffer);
        const startAt = clipsRef.current
          .filter((c) => c.trackId === activeTrack.id)
          .reduce((max, c) => Math.max(max, c.startSec + (c.trimEndSec - c.trimStartSec) + 0.25), 0);
        const clip: TimelineClip = {
          id: clipId,
          trackId: activeTrack.id,
          text: record.text,
          startSec: Number(startAt.toFixed(2)),
          trimStartSec: 0,
          trimEndSec: Number(decoded.duration.toFixed(2)),
          durationSec: Number(decoded.duration.toFixed(2)),
          volume: 1,
          peaks: decoded.peaks,
          audioUrl,
          audioBlob: blob,
          modelUsed: record.modelUsed,
          hasExplicitPauses: record.hasExplicitPauses,
          anchorPinyins: {},
          createdAt: record.createdAt,
        };
        setClips((prev) => [...prev, clip]);
        setSelectedClipId(clip.id);
        showNotice(`已将历史音频载入「${activeTrack.name}」轨道`);
      } catch {
        showNotice("已恢复文案与参数");
      }
    }
    setActiveTab("studio");
  };

  const handleDeleteHistory = async (id: string) => {
    if (playingHistoryId === id) stopTempAudio();
    const next = history.filter((item) => item.id !== id);
    setHistory(next);
    saveHistoryMeta(next);
    await deleteAudioBlob(id);
  };

  const pauseCues = PERFORMANCE_CUES.filter((c) => c.category === "pause");
  const breathCues = PERFORMANCE_CUES.filter((c) => c.category === "breath" || c.category === "reaction");
  const vocalFxCues = PERFORMANCE_CUES.filter((c) => c.category === "vocalfx");

  return (
    <div className="min-h-screen bg-[#F6F7F9] dark:bg-[#0B0F17] text-[#101828] dark:text-[#F1F5F9] flex flex-col">
      {/* Top Bar Contract: 3 zones, single row */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#131A26]/95 backdrop-blur-sm border-b border-[#E4E7EC] dark:border-[#263042]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab("studio")}
            className="text-lg font-bold tracking-tight text-[#101828] dark:text-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer"
          >
            声韵工坊
          </button>

          <nav className="flex items-center gap-6 sm:gap-8 text-sm font-medium">
            {(
              [
                { id: "studio", label: "视频配音" },
                { id: "library", label: "音色库" },
                { id: "history", label: "历史记录" },
              ] as const
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    stopTempAudio();
                    setActiveTab(item.id);
                  }}
                  className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "border-[#1D4ED8] dark:border-[#3B82F6] text-[#101828] dark:text-[#F1F5F9]"
                      : "border-transparent text-[#667085] dark:text-[#94A3B8] hover:text-[#101828] dark:hover:text-[#F1F5F9]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleGenerateSingle}
              disabled={isGenerating || !scriptText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium text-white bg-[#1D4ED8] dark:bg-[#2563EB] hover:bg-[#1E40AF] dark:hover:bg-[#3B82F6] disabled:bg-[#E4E7EC] dark:disabled:bg-[#1B2433] disabled:text-[#98A2B3] dark:disabled:text-[#475569] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {isGenerating ? "合成中…" : "生成并入轨"}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {errorMsg && (
          <div
            role="alert"
            className="px-4 py-3 rounded-xl bg-[#FEF3F2] dark:bg-[#7F1D1D]/25 border border-[#FECDCA] dark:border-[#991B1B]/60 text-sm text-[#B42318] dark:text-[#FCA5A5] flex items-center justify-between gap-4"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-xs font-medium underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              关闭
            </button>
          </div>
        )}

        {(generatingStatus || noticeMsg) && !errorMsg && (
          <div className="px-4 py-2.5 rounded-xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 border border-[#BFDBFE] dark:border-[#1E40AF]/60 text-xs font-medium text-[#1D4ED8] dark:text-[#93C5FD] flex items-center gap-2">
            {generatingStatus && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
            <span>{generatingStatus || noticeMsg}</span>
          </div>
        )}

        {activeTab === "studio" && (
          <div className="space-y-6">
            {/* Row 1: Local Video Stage (pure client-side preview, never uploaded) */}
            <section className="bg-white dark:bg-[#131A26] border border-[#E4E7EC] dark:border-[#263042] rounded-xl overflow-hidden">
              <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] dark:border-[#222C3D]">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#101828] dark:text-[#F1F5F9]">
                    本地视频预览画面
                  </p>
                  <p className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5 truncate">
                    {videoName
                      ? `${videoName} · 纯本地预览，视频不会上传至服务器`
                      : "可选：导入本地视频对照画面剪辑多角色配音，视频仅在浏览器本地解码预览"}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#344054] dark:text-[#E2E8F0] border border-[#E4E7EC] dark:border-[#334155] hover:bg-[#F9FAFB] dark:hover:bg-[#1B2433] cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {videoUrl ? "更换视频" : "导入本地视频"}
                  </button>
                  {videoUrl && (
                    <button
                      type="button"
                      onClick={removeVideo}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#667085] dark:text-[#94A3B8] hover:text-[#B42318] dark:hover:text-[#F87171] hover:bg-[#FEF3F2] dark:hover:bg-[#7F1D1D]/30 cursor-pointer"
                      aria-label="移除本地视频"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setVideoExpanded((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-[#667085] dark:text-[#94A3B8] hover:bg-[#F2F4F7] dark:hover:bg-[#1B2433] cursor-pointer whitespace-nowrap"
                  >
                    {videoExpanded ? (
                      <>
                        收起 <ChevronUp className="w-3.5 h-3.5" />
                      </>
                    ) : (
                      <>
                        展开 <ChevronDown className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={(e) => {
                  loadLocalVideoFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
                className="hidden"
              />

              {videoExpanded &&
                (videoUrl ? (
                  <div className="bg-[#0B0F19] max-h-[340px] flex items-center justify-center">
                    <video
                      ref={videoRef}
                      src={videoUrl}
                      playsInline
                      onClick={handleTogglePlay}
                      onLoadedMetadata={(e) => {
                        const d = e.currentTarget.duration;
                        if (Number.isFinite(d) && d > 0) setVideoDuration(d);
                      }}
                      className="max-h-[340px] w-full object-contain cursor-pointer"
                    />
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingVideo(true);
                    }}
                    onDragLeave={() => setIsDraggingVideo(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingVideo(false);
                      loadLocalVideoFile(e.dataTransfer.files?.[0]);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`m-4 border border-dashed rounded-xl py-8 px-4 text-center cursor-pointer transition-colors ${
                      isDraggingVideo
                        ? "border-[#1D4ED8] dark:border-[#3B82F6] bg-[#EFF6FF] dark:bg-[#1E3A8A]/25"
                        : "border-[#CBD5E1] dark:border-[#334155] bg-[#F9FAFB] dark:bg-[#0F1520] hover:border-[#94A3B8] dark:hover:border-[#475569]"
                    }`}
                  >
                    <p className="text-xs font-medium text-[#344054] dark:text-[#CBD5E1]">
                      点击选择或拖入 MP4 / WebM / MOV 本地视频（仅本地预览，零上传）
                    </p>
                  </div>
                ))}
            </section>

            {/* Row 2: Unified Visual Multi-Track Timeline */}
            <TimelineEditor
              tracks={tracks}
              clips={clips}
              activeTrackId={activeTrackId}
              selectedClipId={selectedClipId}
              videoName={videoName}
              videoDuration={videoDuration}
              videoVolume={videoVolume}
              videoMuted={videoMuted}
              includeVideoInExport={includeVideoInExport}
              playheadSec={playheadSec}
              isPlaying={isPlaying}
              playbackRate={playbackRate}
              isExporting={isExporting}
              canIncludeVideoAudio={canIncludeVideoAudio}
              onTogglePlay={handleTogglePlay}
              onRestart={handleRestart}
              onSeek={handleSeek}
              onCycleRate={handleCycleRate}
              onSelectTrack={(id) => {
                setActiveTrackId(id);
              }}
              onAddTrack={handleAddTrack}
              onRenameTrack={handleRenameTrack}
              onUpdateTrackMix={handleUpdateTrackMix}
              onVideoVolumeChange={(vol) => {
                setVideoMuted(false);
                setVideoVolume(vol);
              }}
              onToggleVideoMute={() => setVideoMuted((m) => !m)}
              onToggleIncludeVideoInExport={setIncludeVideoInExport}
              onSelectClip={handleSelectClip}
              onUpdateClip={handleUpdateClip}
              onDeleteClip={handleDeleteClip}
              onDownloadClip={handleDownloadClip}
              onRegenerateClip={handleRegenerateClip}
              onExportMix={handleExportMix}
            />

            {/* Row 3: Full Script Editor + Polyphones & Inline Anchors + Character Voice Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-5">
                <section className="bg-white dark:bg-[#131A26] border border-[#E4E7EC] dark:border-[#263042] rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[#667085] dark:text-[#94A3B8]">当前目标音轨：</span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#101828] dark:text-[#F1F5F9]">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: activeTrack?.color }}
                          aria-hidden="true"
                        />
                        {activeTrack?.name}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => pickRandomSample()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Shuffle className="w-3 h-3" />
                        随机换一条
                      </button>
                      <button
                        type="button"
                        onClick={() => pickRandomSample("single")}
                        className="text-[#475467] dark:text-[#CBD5E1] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        随机单人
                      </button>
                      <button
                        type="button"
                        onClick={() => pickRandomSample("dialogue")}
                        className="text-[#475467] dark:text-[#CBD5E1] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        随机对话
                      </button>
                    </div>
                  </div>

                  <textarea
                    ref={textareaRef}
                    rows={7}
                    value={scriptText}
                    onChange={(e) => setScriptText(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                        e.preventDefault();
                        handleGenerateSingle();
                      }
                    }}
                    placeholder={
                      "输入单人旁白或多人对话台词：\n单人：直接输入后点「生成并放到轨道」\n多人：每行用「角色名: 台词」格式，点「按对话拆轨生成」即可自动分轨"
                    }
                    className="w-full p-4 text-[15px] leading-relaxed rounded-lg border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] resize-y focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA] text-[#101828] dark:text-[#F1F5F9] placeholder:text-[#98A2B3] dark:placeholder:text-[#64748B]"
                  />

                  {/* Cue Insertion Toolbar */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-[#667085] dark:text-[#94A3B8] mr-1 whitespace-nowrap">
                        插入停顿：
                      </span>
                      {pauseCues.map((cue) => (
                        <button
                          key={cue.id}
                          type="button"
                          onClick={() => insertCueAtCursor(cue.insertText)}
                          className="px-2.5 py-1 rounded-md text-xs font-medium text-[#344054] dark:text-[#E2E8F0] bg-[#F2F4F7] dark:bg-[#1B2433] hover:bg-[#E4E7EC] dark:hover:bg-[#253147] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {cue.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-[#667085] dark:text-[#94A3B8] mr-1 whitespace-nowrap">
                        呼吸与情绪：
                      </span>
                      {breathCues.map((cue) => (
                        <button
                          key={cue.id}
                          type="button"
                          onClick={() => insertCueAtCursor(cue.insertText)}
                          className="px-2.5 py-1 rounded-md text-xs font-medium text-[#1D4ED8] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {cue.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => wrapSelectionWithTag("<pant>", "</pant>")}
                        title="选中台词包裹为喘气说话片段，也可直接点击插入"
                        className="px-2.5 py-1 rounded-md text-xs font-medium text-[#1D4ED8] dark:text-[#93C5FD] border border-[#BFDBFE] dark:border-[#1E40AF] bg-white dark:bg-[#0F172A] hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A]/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        喘气说
                      </button>
                      <button
                        type="button"
                        onClick={() => wrapSelectionWithTag("<whisper>", "</whisper>")}
                        title="选中台词包裹为悄悄话/耳语片段，也可直接点击插入"
                        className="px-2.5 py-1 rounded-md text-xs font-medium text-[#1D4ED8] dark:text-[#93C5FD] border border-[#BFDBFE] dark:border-[#1E40AF] bg-white dark:bg-[#0F172A] hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A]/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        悄悄话
                      </button>
                      <button
                        type="button"
                        onClick={wrapSelectionWithAnchor}
                        title="选中文字后点击即可包裹为 {文字} 多音字锚点"
                        className="px-2.5 py-1 rounded-md text-xs font-medium text-[#344054] dark:text-[#E2E8F0] border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] hover:bg-[#F9FAFB] dark:hover:bg-[#1B2433] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        锚点 {"{}"}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-[#667085] dark:text-[#94A3B8] mr-1 whitespace-nowrap">
                          插入声效：
                        </span>
                        {vocalFxCues.map((cue) => (
                          <button
                            key={cue.id}
                            type="button"
                            onClick={() => insertCueAtCursor(cue.insertText)}
                            title={`在台词光标处插入 ${cue.insertText.trim()}`}
                            className="px-2.5 py-1 rounded-md text-xs font-medium text-[#9A3412] dark:text-[#FDBA74] bg-[#FFF7ED] dark:bg-[#7C2D12]/30 hover:bg-[#FFEDD5] dark:hover:bg-[#7C2D12]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {cue.label}
                          </button>
                        ))}
                      </div>

                      <span className="font-mono text-xs tabular-nums text-[#667085] dark:text-[#94A3B8] whitespace-nowrap shrink-0">
                        {scriptText.length} / 4000
                      </span>
                    </div>

                    {/* One-click standalone wordless vocalization bar */}
                    <div className="pt-2.5 border-t border-dashed border-[#E4E7EC] dark:border-[#263042] flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-[#667085] dark:text-[#94A3B8] mr-1 whitespace-nowrap">
                        无台词声效直出：
                      </span>
                      {NON_VERBAL_FX.map((fx) => (
                        <button
                          key={fx.id}
                          type="button"
                          disabled={isGenerating}
                          onClick={() => handleGenerateStandaloneFx(fx)}
                          title={`${fx.description}（直接生成纯声效片段放到当前角色音轨）`}
                          className="px-2.5 py-1 rounded-md text-xs font-medium text-[#344054] dark:text-[#E2E8F0] border border-[#E4E7EC] dark:border-[#334155] bg-white dark:bg-[#0F172A] hover:border-[#93C5FD] dark:hover:border-[#3B82F6] hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A]/30 hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                        >
                          + {fx.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Generate Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#F2F4F7] dark:border-[#222C3D]">
                    <button
                      type="button"
                      onClick={handleGenerateDialogueSplit}
                      disabled={isGenerating || !scriptText.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-[#344054] dark:text-[#E2E8F0] border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] hover:bg-[#F9FAFB] dark:hover:bg-[#1B2433] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Users className="w-3.5 h-3.5" />
                      按对话拆轨生成
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateSingle}
                      disabled={isGenerating || !scriptText.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#1D4ED8] dark:bg-[#2563EB] hover:bg-[#1E40AF] dark:hover:bg-[#3B82F6] disabled:bg-[#E4E7EC] dark:disabled:bg-[#1B2433] disabled:text-[#98A2B3] dark:disabled:text-[#475569] transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                    >
                      {isGenerating ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      生成并放到「{activeTrack?.name}」轨道
                    </button>
                  </div>
                </section>

                <PronunciationPanel
                  text={scriptText}
                  rules={pronunciations}
                  onChangeRules={setPronunciations}
                  anchorPinyins={anchorPinyins}
                  onChangeAnchorPinyin={handleChangeAnchorPinyin}
                  onLocateAnchor={handleLocateAnchor}
                />
              </div>

              <div className="lg:col-span-5">
                <CharacterSidebar
                  tracks={tracks}
                  activeTrackId={activeTrackId}
                  onSelectTrack={setActiveTrackId}
                  onAddTrack={handleAddTrack}
                  onRenameTrack={handleRenameTrack}
                  onDeleteTrack={handleDeleteTrack}
                  onUpdateTrackSettings={handleUpdateTrackSettings}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === "library" && (
          <VoiceLibraryView
            onSelectPersona={handleSelectPersona}
            previewingId={previewingId}
            playingPreviewId={playingPreviewId}
            onPreviewPersona={handlePreviewPersona}
          />
        )}

        {activeTab === "history" && (
          <HistoryView
            records={history}
            playingId={playingHistoryId}
            onPlayRecord={handlePlayHistory}
            onDownloadRecord={handleDownloadHistory}
            onRestoreRecord={handleRestoreHistory}
            onDeleteRecord={handleDeleteHistory}
            onGoStudio={() => setActiveTab("studio")}
          />
        )}
      </main>
    </div>
  );
}
