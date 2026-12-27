import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { CharacterTrack, TimelineClip, VideoSegment } from "../data/voiceLibrary";
import { formatTimecode } from "../utils/audioDb";

interface TimelineEditorProps {
  tracks: CharacterTrack[];
  clips: TimelineClip[];
  activeTrackId: string;
  selectedClipId: string | null;
  videoSegments: VideoSegment[];
  activeVideoSegmentId: string | null;
  videoDuration: number;
  videoVolume: number;
  videoMuted: boolean;
  includeVideoInExport: boolean;
  playheadSec: number;
  isPlaying: boolean;
  playbackRate: number;
  isExporting: boolean;
  canIncludeVideoAudio: boolean;
  backendAvailable?: boolean;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (timeSec: number) => void;
  onCycleRate: () => void;
  onSelectTrack: (trackId: string) => void;
  onAddTrack: (options?: { name?: string; pitch?: number; speed?: number }) => void;
  onRenameTrack: (trackId: string, name: string) => void;
  onUpdateTrackMix: (trackId: string, patch: Partial<Pick<CharacterTrack, "volume" | "muted" | "solo">>) => void;
  onReorderVideoSegments: (fromIndex: number, toIndex: number) => void;
  onVideoVolumeChange: (vol: number) => void;
  onToggleVideoMute: () => void;
  onToggleIncludeVideoInExport: (val: boolean) => void;
  onSelectClip: (clip: TimelineClip) => void;
  onUpdateClip: (clipId: string, patch: Partial<TimelineClip>) => void;
  onDeleteClip: (clipId: string) => void;
  onPlayClip: (clip: TimelineClip) => void;
  onDownloadClip: (clip: TimelineClip) => void;
  onRegenerateClip: (clip: TimelineClip) => void;
  onExportMix: () => void;
}

type DragState = {
  clipId: string;
  mode: "move" | "trim-start" | "trim-end";
  startX: number;
  origStartSec: number;
  origTrimStart: number;
  origTrimEnd: number;
  durationSec: number;
};

function snap(sec: number): number {
  return Math.round(sec * 20) / 20;
}

function ClipWaveform({
  peaks,
  durationSec,
  trimStartSec,
  trimEndSec,
  color,
}: {
  peaks: number[];
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  color: string;
}) {
  const safeDur = Math.max(0.05, durationSec);
  const startIdx = Math.floor((trimStartSec / safeDur) * peaks.length);
  const endIdx = Math.max(startIdx + 1, Math.ceil((trimEndSec / safeDur) * peaks.length));
  const slice = peaks.slice(startIdx, endIdx);

  return (
    <div className="absolute inset-x-2 inset-y-1 flex items-center gap-[1.5px] pointer-events-none opacity-85 overflow-hidden">
      {slice.map((amp, i) => (
        <span
          key={i}
          className="flex-1 rounded-[1px] min-w-[1px]"
          style={{
            height: `${Math.max(12, Math.round(amp * 86))}%`,
            backgroundColor: color,
          }}
        />
      ))}
    </div>
  );
}

export function TimelineEditor({
  tracks,
  clips,
  activeTrackId,
  selectedClipId,
  videoSegments,
  activeVideoSegmentId,
  videoDuration,
  videoVolume,
  videoMuted,
  includeVideoInExport,
  playheadSec,
  isPlaying,
  playbackRate,
  isExporting,
  canIncludeVideoAudio,
  backendAvailable = false,
  onTogglePlay,
  onRestart,
  onSeek,
  onCycleRate,
  onSelectTrack,
  onAddTrack,
  onRenameTrack,
  onUpdateTrackMix,
  onReorderVideoSegments,
  onVideoVolumeChange,
  onToggleVideoMute,
  onToggleIncludeVideoInExport,
  onSelectClip,
  onUpdateClip,
  onDeleteClip,
  onPlayClip,
  onDownloadClip,
  onRegenerateClip,
  onExportMix,
}: TimelineEditorProps) {
  const [pxPerSec, setPxPerSec] = useState(72);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [dragVideoIdx, setDragVideoIdx] = useState<number | null>(null);
  const [dragOverVideoIdx, setDragOverVideoIdx] = useState<number | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);

  const hasVideo = videoSegments.length > 0;

  const videoLayouts = useMemo(() => {
    let cursor = 0;
    return videoSegments.map((seg, index) => {
      const dur = Math.max(0.2, seg.durationSec || 0);
      const startSec = cursor;
      cursor += dur;
      return { seg, index, startSec, durationSec: dur };
    });
  }, [videoSegments]);

  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) ?? null,
    [clips, selectedClipId]
  );

  const totalDurationSec = useMemo(() => {
    let maxEnd = Math.max(16, videoDuration || 0);
    for (const c of clips) {
      const end = c.startSec + Math.max(0.1, c.trimEndSec - c.trimStartSec);
      if (end > maxEnd) maxEnd = end;
    }
    return Math.ceil(maxEnd + 4);
  }, [clips, videoDuration]);

  const timelineWidth = Math.max(640, Math.round(totalDurationSec * pxPerSec));

  const rulerStep = pxPerSec >= 100 ? 1 : pxPerSec >= 55 ? 2 : 5;
  const ticks = useMemo(() => {
    const out: number[] = [];
    for (let t = 0; t <= totalDurationSec; t += rulerStep) {
      out.push(t);
    }
    return out;
  }, [totalDurationSec, rulerStep]);

  const hasSolo = tracks.some((t) => t.solo);

  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      const deltaSec = (e.clientX - dragState.startX) / pxPerSec;

      if (dragState.mode === "move") {
        const nextStart = Math.max(0, snap(dragState.origStartSec + deltaSec));
        onUpdateClip(dragState.clipId, { startSec: nextStart });
      } else if (dragState.mode === "trim-start") {
        const maxTrimStart = Math.max(0, dragState.origTrimEnd - 0.15);
        const rawTrimStart = dragState.origTrimStart + deltaSec;
        const clampedTrimStart = Math.max(0, Math.min(maxTrimStart, snap(rawTrimStart)));
        const appliedDelta = clampedTrimStart - dragState.origTrimStart;
        const nextStart = Math.max(0, Number((dragState.origStartSec + appliedDelta).toFixed(2)));
        onUpdateClip(dragState.clipId, {
          trimStartSec: Number(clampedTrimStart.toFixed(2)),
          startSec: nextStart,
        });
      } else if (dragState.mode === "trim-end") {
        const minTrimEnd = Math.min(dragState.durationSec, dragState.origTrimStart + 0.15);
        const nextTrimEnd = Math.max(
          minTrimEnd,
          Math.min(dragState.durationSec, snap(dragState.origTrimEnd + deltaSec))
        );
        onUpdateClip(dragState.clipId, { trimEndSec: Number(nextTrimEnd.toFixed(2)) });
      }
    };

    const handleUp = () => {
      setDragState(null);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [dragState, pxPerSec, onUpdateClip]);

  const handleRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = rulerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    onSeek(Number((x / pxPerSec).toFixed(2)));
  };

  const beginDrag = (
    e: React.PointerEvent,
    clip: TimelineClip,
    mode: DragState["mode"]
  ) => {
    e.stopPropagation();
    onSelectClip(clip);
    setDragState({
      clipId: clip.id,
      mode,
      startX: e.clientX,
      origStartSec: clip.startSec,
      origTrimStart: clip.trimStartSec,
      origTrimEnd: clip.trimEndSec,
      durationSec: clip.durationSec,
    });
  };

  const startRenameTrack = (track: CharacterTrack) => {
    setEditingTrackId(track.id);
    setEditingName(track.name);
  };

  const commitRenameTrack = (trackId: string) => {
    const cleaned = editingName.trim();
    if (cleaned) {
      onRenameTrack(trackId, cleaned);
    }
    setEditingTrackId(null);
  };

  return (
    <section className="bg-white dark:bg-[#131A26] border border-[#E4E7EC] dark:border-[#263042] rounded-xl overflow-hidden">
      {/* Transport & Export Header */}
      <div className="px-5 py-3.5 border-b border-[#EAECF0] dark:border-[#222C3D] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={clips.length === 0 && !videoDuration}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#1D4ED8] dark:bg-[#2563EB] text-white hover:bg-[#1E40AF] dark:hover:bg-[#3B82F6] disabled:bg-[#E4E7EC] dark:disabled:bg-[#1B2433] disabled:text-[#98A2B3] dark:disabled:text-[#475569] transition-colors cursor-pointer disabled:cursor-not-allowed"
            aria-label={isPlaying ? "暂停" : "播放全部音轨"}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#475467] dark:text-[#CBD5E1] hover:bg-[#F2F4F7] dark:hover:bg-[#1B2433] cursor-pointer"
            aria-label="回到开头"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <span className="font-mono text-xs tabular-nums text-[#101828] dark:text-[#F1F5F9] min-w-[116px]">
            {formatTimecode(playheadSec)}{" "}
            <span className="text-[#98A2B3] dark:text-[#64748B]">/</span>{" "}
            {formatTimecode(
              Math.max(videoDuration, ...clips.map((c) => c.startSec + (c.trimEndSec - c.trimStartSec)), 0)
            )}
          </span>

          <button
            type="button"
            onClick={onCycleRate}
            className="px-2 py-1 rounded-md font-mono text-xs tabular-nums text-[#344054] dark:text-[#E2E8F0] border border-[#E4E7EC] dark:border-[#334155] hover:bg-[#F9FAFB] dark:hover:bg-[#1B2433] cursor-pointer whitespace-nowrap"
          >
            {playbackRate}×
          </button>

          <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-[#EAECF0] dark:border-[#222C3D]">
            <span className="text-[11px] text-[#667085] dark:text-[#94A3B8] whitespace-nowrap">
              缩放
            </span>
            <input
              type="range"
              min={36}
              max={150}
              step={4}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="studio-slider w-24"
              aria-label="时间轴缩放"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canIncludeVideoAudio && (
            <label className="inline-flex items-center gap-1.5 text-xs text-[#475467] dark:text-[#CBD5E1] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={includeVideoInExport}
                onChange={(e) => onToggleIncludeVideoInExport(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-[#D0D5DD] dark:border-[#475569] text-[#1D4ED8]"
              />
              混入原视频声音
            </label>
          )}

          <button
            type="button"
            onClick={() => onAddTrack()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#344054] dark:text-[#E2E8F0] border border-[#E4E7EC] dark:border-[#334155] hover:bg-[#F9FAFB] dark:hover:bg-[#1B2433] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            新建角色轨
          </button>

          <button
            type="button"
            onClick={onExportMix}
            disabled={isExporting || (clips.length === 0 && !includeVideoInExport)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-white bg-[#101828] dark:bg-[#2563EB] hover:bg-[#1D2939] dark:hover:bg-[#3B82F6] disabled:bg-[#E4E7EC] dark:disabled:bg-[#1B2433] disabled:text-[#98A2B3] dark:disabled:text-[#475569] transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {isExporting ? "混音导出中…" : "导出合成 WAV"}
          </button>
        </div>
      </div>

      {/* Multi-Track Grid */}
      <div className="flex">
        {/* Left Sticky Track Headers */}
        <div className="w-44 sm:w-52 shrink-0 border-r border-[#E4E7EC] dark:border-[#263042] bg-[#F9FAFB] dark:bg-[#0F1520]">
          {/* Ruler corner */}
          <div className="h-8 px-3 flex items-center text-[11px] font-medium text-[#667085] dark:text-[#94A3B8] border-b border-[#EAECF0] dark:border-[#222C3D]">
            音轨 / 双击改角色名
          </div>

          {/* Original Video Track Header */}
          <div className="h-14 px-3 py-2 border-b border-[#EAECF0] dark:border-[#222C3D] flex flex-col justify-center gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] truncate">
                {hasVideo
                  ? videoSegments.length > 1
                    ? `原视频（${videoSegments.length}段）`
                    : "原视频音频"
                  : "原视频（未导入）"}
              </span>
              <button
                type="button"
                onClick={onToggleVideoMute}
                disabled={!hasVideo}
                className="text-[#667085] dark:text-[#94A3B8] hover:text-[#101828] dark:hover:text-[#F1F5F9] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                aria-label={videoMuted ? "取消静音原视频" : "静音原视频"}
              >
                {videoMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                disabled={!hasVideo}
                value={videoMuted ? 0 : videoVolume}
                onChange={(e) => onVideoVolumeChange(Number(e.target.value))}
                className="studio-slider flex-1 h-4 disabled:opacity-40"
                aria-label="原视频音量"
              />
              <span className="font-mono text-[10px] tabular-nums text-[#667085] dark:text-[#94A3B8] w-8 text-right">
                {videoMuted ? "0%" : `${Math.round(videoVolume * 100)}%`}
              </span>
            </div>
          </div>

          {/* Character Track Headers */}
          {tracks.map((track) => {
            const active = track.id === activeTrackId;
            const audible = hasSolo ? track.solo && !track.muted : !track.muted;
            const isEditing = editingTrackId === track.id;

            return (
              <div
                key={track.id}
                onClick={() => onSelectTrack(track.id)}
                className={`h-16 px-3 py-2 border-b border-[#EAECF0] dark:border-[#222C3D] flex flex-col justify-center gap-1.5 cursor-pointer transition-colors group ${
                  active
                    ? "bg-[#EFF6FF]/60 dark:bg-[#1E3A8A]/25"
                    : "hover:bg-[#F2F4F7]/70 dark:hover:bg-[#1B2433]/60"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: track.color, opacity: audible ? 1 : 0.35 }}
                      aria-hidden="true"
                    />
                    {isEditing ? (
                      <input
                        type="text"
                        autoFocus
                        maxLength={16}
                        value={editingName}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setEditingName(e.target.value)}
                        onBlur={() => commitRenameTrack(track.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitRenameTrack(track.id);
                          if (e.key === "Escape") setEditingTrackId(null);
                        }}
                        className="w-full min-w-0 px-1.5 py-0.5 text-xs font-semibold rounded border border-[#93C5FD] dark:border-[#3B82F6] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] focus:outline-none"
                      />
                    ) : (
                      <>
                        <span
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            startRenameTrack(track);
                          }}
                          title="双击重命名角色"
                          className="text-xs font-semibold text-[#101828] dark:text-[#F1F5F9] truncate"
                        >
                          {track.name}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startRenameTrack(track);
                          }}
                          title="重命名角色"
                          aria-label={`重命名 ${track.name}`}
                          className="opacity-0 group-hover:opacity-100 text-[#98A2B3] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] transition-opacity shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => onUpdateTrackMix(track.id, { muted: !track.muted })}
                      title="静音此轨道"
                      className={`w-5 h-5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                        track.muted
                          ? "bg-[#B42318] text-white"
                          : "bg-[#EAECF0] dark:bg-[#253147] text-[#475467] dark:text-[#CBD5E1] hover:bg-[#D0D5DD] dark:hover:bg-[#334155]"
                      }`}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateTrackMix(track.id, { solo: !track.solo })}
                      title="独奏此轨道"
                      className={`w-5 h-5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                        track.solo
                          ? "bg-[#B45309] text-white"
                          : "bg-[#EAECF0] dark:bg-[#253147] text-[#475467] dark:text-[#CBD5E1] hover:bg-[#D0D5DD] dark:hover:bg-[#334155]"
                      }`}
                    >
                      S
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={track.muted ? 0 : track.volume}
                    onChange={(e) =>
                      onUpdateTrackMix(track.id, { volume: Number(e.target.value), muted: false })
                    }
                    className="studio-slider flex-1 h-4"
                    aria-label={`${track.name} 音量`}
                  />
                  <span className="font-mono text-[10px] tabular-nums text-[#667085] dark:text-[#94A3B8] w-8 text-right">
                    {track.muted ? "0%" : `${Math.round(track.volume * 100)}%`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Scrollable Lanes */}
        <div className="flex-1 overflow-x-auto select-none">
          <div className="relative" style={{ width: timelineWidth }}>
            {/* Time Ruler */}
            <div
              ref={rulerRef}
              onClick={handleRulerClick}
              className="h-8 border-b border-[#EAECF0] dark:border-[#222C3D] bg-[#FCFCFD] dark:bg-[#0F1520] relative cursor-pointer"
            >
              {ticks.map((t) => (
                <div
                  key={t}
                  className="absolute top-0 bottom-0 border-l border-[#E4E7EC] dark:border-[#263042]"
                  style={{ left: t * pxPerSec }}
                >
                  <span className="ml-1 font-mono text-[10px] tabular-nums text-[#667085] dark:text-[#94A3B8]">
                    {t}s
                  </span>
                </div>
              ))}
            </div>

            {/* Multi-Segment Video Lane (drag to reorder) */}
            <div className="h-14 border-b border-[#EAECF0] dark:border-[#222C3D] relative bg-[#F9FAFB]/60 dark:bg-[#0F1520]/60">
              {videoLayouts.length > 0 ? (
                videoLayouts.map(({ seg, index, startSec, durationSec }) => {
                  const isActiveSeg = seg.id === activeVideoSegmentId;
                  const isDragging = dragVideoIdx === index;
                  const isDragOver = dragOverVideoIdx === index && dragVideoIdx !== null && dragVideoIdx !== index;
                  return (
                    <div
                      key={seg.id}
                      draggable
                      onDragStart={(e) => {
                        setDragVideoIdx(index);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", `video-seg:${index}`);
                      }}
                      onDragOver={(e) => {
                        if (dragVideoIdx === null) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        setDragOverVideoIdx(index);
                      }}
                      onDragLeave={() => {
                        setDragOverVideoIdx((curr) => (curr === index ? null : curr));
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragVideoIdx !== null && dragVideoIdx !== index) {
                          onReorderVideoSegments(dragVideoIdx, index);
                        }
                        setDragVideoIdx(null);
                        setDragOverVideoIdx(null);
                      }}
                      onDragEnd={() => {
                        setDragVideoIdx(null);
                        setDragOverVideoIdx(null);
                      }}
                      onClick={() => onSeek(Number(startSec.toFixed(2)))}
                      title={`#${index + 1} ${seg.name}（${formatTimecode(durationSec)}）· 点击跳转，拖动调整顺序`}
                      style={{
                        left: startSec * pxPerSec,
                        width: Math.max(36, durationSec * pxPerSec - 2),
                        borderColor: isDragOver
                          ? "#2563EB"
                          : isActiveSeg
                            ? seg.color
                            : `${seg.color}88`,
                        backgroundColor: `${seg.color}26`,
                      }}
                      className={`absolute top-2 bottom-2 rounded-md border-2 px-2 flex items-center gap-1.5 text-[11px] font-medium text-[#1E293B] dark:text-[#F1F5F9] cursor-grab active:cursor-grabbing overflow-hidden transition-opacity ${
                        isDragging ? "opacity-45" : "opacity-100"
                      } ${isDragOver ? "ring-2 ring-[#2563EB]/40" : ""}`}
                    >
                      <span
                        className="inline-flex items-center justify-center w-4 h-4 rounded text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: seg.color }}
                      >
                        {index + 1}
                      </span>
                      <span className="truncate">{seg.name}</span>
                      <span className="font-mono text-[10px] tabular-nums text-[#475569] dark:text-[#94A3B8] shrink-0 hidden sm:inline">
                        {formatTimecode(durationSec)}
                      </span>
                    </div>
                  );
                })
              ) : (
                <div className="h-full flex items-center px-3 text-[11px] text-[#98A2B3] dark:text-[#475569]">
                  导入一段或多段本地视频后，可在此拖动调整播放顺序
                </div>
              )}
            </div>

            {/* Character Audio Lanes */}
            {tracks.map((track) => {
              const laneClips = clips.filter((c) => c.trackId === track.id);
              const audible = hasSolo ? track.solo && !track.muted : !track.muted;

              return (
                <div
                  key={track.id}
                  onClick={() => onSelectTrack(track.id)}
                  className={`h-16 border-b border-[#EAECF0] dark:border-[#222C3D] relative ${
                    track.id === activeTrackId
                      ? "bg-[#EFF6FF]/25 dark:bg-[#1E3A8A]/15"
                      : "bg-white dark:bg-[#131A26]"
                  }`}
                >
                  {ticks.map((t) => (
                    <div
                      key={t}
                      className="absolute inset-y-0 border-l border-[#F2F4F7] dark:border-[#1E2636] pointer-events-none"
                      style={{ left: t * pxPerSec }}
                    />
                  ))}

                  {laneClips.length === 0 && (
                    <div className="h-full flex items-center px-3 text-[11px] text-[#CBD5E1] dark:text-[#475569] pointer-events-none">
                      {backendAvailable
                        ? "在下方输入台词或点击无台词声效直出到本轨"
                        : "在下方输入台词后点击生成即可入轨"}
                    </div>
                  )}

                  {laneClips.map((clip) => {
                    const playLen = Math.max(0.15, clip.trimEndSec - clip.trimStartSec);
                    const leftPx = clip.startSec * pxPerSec;
                    const widthPx = Math.max(28, playLen * pxPerSec);
                    const isSelected = clip.id === selectedClipId;

                    return (
                      <div
                        key={clip.id}
                        onPointerDown={(e) => beginDrag(e, clip, "move")}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectClip(clip);
                        }}
                        style={{
                          left: leftPx,
                          width: widthPx,
                          borderColor: isSelected ? track.color : `${track.color}99`,
                          backgroundColor: audible ? `${track.color}22` : "rgba(148,163,184,0.14)",
                        }}
                        className={`absolute top-2 bottom-2 rounded-lg border-2 cursor-grab active:cursor-grabbing overflow-hidden group ${
                          isSelected ? "shadow-xs z-10" : "z-0"
                        }`}
                      >
                        <ClipWaveform
                          peaks={clip.peaks}
                          durationSec={clip.durationSec}
                          trimStartSec={clip.trimStartSec}
                          trimEndSec={clip.trimEndSec}
                          color={audible ? track.color : "#64748B"}
                        />

                        {/* Clip Label */}
                        <div className="absolute top-0.5 left-2.5 right-2.5 flex items-center justify-between gap-1 pointer-events-none">
                          <span className="text-[10px] font-medium text-[#101828] dark:text-[#F1F5F9] truncate bg-white/85 dark:bg-[#0F172A]/85 px-1 rounded">
                            {clip.text}
                          </span>
                        </div>

                        {/* Left Trim Handle */}
                        <div
                          onPointerDown={(e) => beginDrag(e, clip, "trim-start")}
                          title="拖动裁切起点"
                          className="absolute inset-y-0 left-0 w-2.5 cursor-ew-resize hover:bg-black/20 flex items-center justify-center"
                        >
                          <span className="w-0.5 h-5 rounded-full bg-white/90 shadow-xs" />
                        </div>

                        {/* Right Trim Handle */}
                        <div
                          onPointerDown={(e) => beginDrag(e, clip, "trim-end")}
                          title="拖动裁切终点"
                          className="absolute inset-y-0 right-0 w-2.5 cursor-ew-resize hover:bg-black/20 flex items-center justify-center"
                        >
                          <span className="w-0.5 h-5 rounded-full bg-white/90 shadow-xs" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Playhead */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#DC2626] dark:bg-[#EF4444] pointer-events-none z-20"
              style={{ left: playheadSec * pxPerSec }}
            >
              <div className="w-2.5 h-2.5 -ml-[4px] bg-[#DC2626] dark:bg-[#EF4444] rounded-b-sm" />
            </div>
          </div>
        </div>
      </div>

      {/* Selected Clip Precision Inspector */}
      {selectedClip && (
        <div className="px-5 py-3.5 bg-[#F9FAFB] dark:bg-[#0F1520] border-t border-[#EAECF0] dark:border-[#222C3D] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-1.5">
              <span className="text-[#667085] dark:text-[#94A3B8] whitespace-nowrap">轨道起点</span>
              <input
                type="number"
                min={0}
                step={0.1}
                value={selectedClip.startSec.toFixed(2)}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, {
                    startSec: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-20 px-2 py-1 rounded border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] font-mono text-xs tabular-nums"
              />
              <span className="text-[#667085] dark:text-[#94A3B8]">s</span>
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span className="text-[#667085] dark:text-[#94A3B8] whitespace-nowrap">裁切起点</span>
              <input
                type="number"
                min={0}
                max={Math.max(0, selectedClip.trimEndSec - 0.15)}
                step={0.1}
                value={selectedClip.trimStartSec.toFixed(2)}
                onChange={(e) => {
                  const val = Math.max(
                    0,
                    Math.min(selectedClip.trimEndSec - 0.15, Number(e.target.value) || 0)
                  );
                  onUpdateClip(selectedClip.id, { trimStartSec: Number(val.toFixed(2)) });
                }}
                className="w-20 px-2 py-1 rounded border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] font-mono text-xs tabular-nums"
              />
              <span className="text-[#667085] dark:text-[#94A3B8]">s</span>
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span className="text-[#667085] dark:text-[#94A3B8] whitespace-nowrap">裁切终点</span>
              <input
                type="number"
                min={selectedClip.trimStartSec + 0.15}
                max={selectedClip.durationSec}
                step={0.1}
                value={selectedClip.trimEndSec.toFixed(2)}
                onChange={(e) => {
                  const val = Math.max(
                    selectedClip.trimStartSec + 0.15,
                    Math.min(
                      selectedClip.durationSec,
                      Number(e.target.value) || selectedClip.durationSec
                    )
                  );
                  onUpdateClip(selectedClip.id, { trimEndSec: Number(val.toFixed(2)) });
                }}
                className="w-20 px-2 py-1 rounded border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] font-mono text-xs tabular-nums"
              />
              <span className="text-[#667085] dark:text-[#94A3B8]">s</span>
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span className="text-[#667085] dark:text-[#94A3B8] whitespace-nowrap">片段音量</span>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={selectedClip.volume}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, { volume: Number(e.target.value) })
                }
                className="studio-slider w-20 h-4"
              />
              <span className="font-mono text-[11px] tabular-nums text-[#344054] dark:text-[#E2E8F0] w-9">
                {Math.round(selectedClip.volume * 100)}%
              </span>
            </label>

            <span className="font-mono text-[11px] tabular-nums text-[#667085] dark:text-[#94A3B8]">
              有效时长 {formatTimecode(Math.max(0, selectedClip.trimEndSec - selectedClip.trimStartSec))}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onPlayClip(selectedClip)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white bg-[#1D4ED8] dark:bg-[#2563EB] hover:bg-[#1E40AF] dark:hover:bg-[#3B82F6] cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3 h-3" />
              试听此段
            </button>
            <button
              type="button"
              onClick={() => onRegenerateClip(selectedClip)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#344054] dark:text-[#E2E8F0] bg-white dark:bg-[#1B2433] border border-[#E4E7EC] dark:border-[#334155] hover:bg-[#F2F4F7] dark:hover:bg-[#253147] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重合成此段
            </button>
            <button
              type="button"
              onClick={() => onDownloadClip(selectedClip)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/55 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              下载片段
            </button>
            <button
              type="button"
              onClick={() => onDeleteClip(selectedClip.id)}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#667085] dark:text-[#94A3B8] hover:text-[#B42318] dark:hover:text-[#F87171] hover:bg-[#FEF3F2] dark:hover:bg-[#7F1D1D]/30 cursor-pointer"
              aria-label="删除此片段"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
