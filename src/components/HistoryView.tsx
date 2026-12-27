import { ArrowUpRight, Download, Play, Square, Trash2 } from "lucide-react";
import { formatTimecode, type HistoryRecord } from "../utils/audioDb";

interface HistoryViewProps {
  records: HistoryRecord[];
  playingId: string | null;
  onPlayRecord: (record: HistoryRecord) => void;
  onDownloadRecord: (record: HistoryRecord) => void;
  onRestoreRecord: (record: HistoryRecord) => void;
  onDeleteRecord: (id: string) => void;
  onGoStudio: () => void;
}

export function HistoryView({
  records,
  playingId,
  onPlayRecord,
  onDownloadRecord,
  onRestoreRecord,
  onDeleteRecord,
  onGoStudio,
}: HistoryViewProps) {
  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-[#E4E7EC] dark:border-[#263042]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#101828] dark:text-[#F1F5F9]">
            配音历史记录
          </h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-1">
            音频与参数缓存在本地浏览器中，刷新页面后仍可回听、下载或载入到当前角色轨道。
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-[#667085] dark:text-[#94A3B8] whitespace-nowrap shrink-0">
          共 {records.length} 条记录
        </span>
      </div>

      {records.length === 0 ? (
        <div className="bg-white dark:bg-[#131A26] border border-[#E4E7EC] dark:border-[#263042] rounded-xl p-12 text-center">
          <p className="text-sm font-medium text-[#344054] dark:text-[#E2E8F0]">还没有生成过配音</p>
          <p className="text-xs text-[#667085] dark:text-[#94A3B8] mt-1.5">
            前往视频配音页输入台词，生成并入轨后会自动保存至此。
          </p>
          <button
            type="button"
            onClick={onGoStudio}
            className="mt-4 px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] transition-colors cursor-pointer"
          >
            前往视频配音
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#131A26] border border-[#E4E7EC] dark:border-[#263042] rounded-xl divide-y divide-[#EAECF0] dark:divide-[#222C3D] overflow-hidden">
          {records.map((record) => {
            const isPlaying = playingId === record.id;
            const timeLabel = new Date(record.createdAt).toLocaleString("zh-CN", {
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            });
            return (
              <div
                key={record.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F9FAFB] dark:hover:bg-[#1B2433]/60 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#667085] dark:text-[#94A3B8]">
                    <span className="font-medium text-[#344054] dark:text-[#E2E8F0]">
                      {record.voiceLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{record.dialectLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {record.settings.speed.toFixed(2)}×
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatTimecode(record.durationSec)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{timeLabel}</span>
                  </div>
                  <p className="text-sm text-[#101828] dark:text-[#F1F5F9] leading-relaxed line-clamp-2">
                    {record.text}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPlayRecord(record)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isPlaying ? "停止" : "播放"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestoreRecord(record)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-[#344054] dark:text-[#E2E8F0] border border-[#E4E7EC] dark:border-[#334155] hover:bg-white dark:hover:bg-[#1B2433] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    载入轨道
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownloadRecord(record)}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#475467] dark:text-[#CBD5E1] hover:bg-[#EAECF0]/60 dark:hover:bg-[#253147] transition-colors cursor-pointer"
                    aria-label="下载 WAV"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(record.id)}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#667085] dark:text-[#94A3B8] hover:text-[#B42318] dark:hover:text-[#F87171] hover:bg-[#FEF3F2] dark:hover:bg-[#7F1D1D]/30 transition-colors cursor-pointer"
                    aria-label="删除记录"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
