import { useState } from "react";
import { Loader2, Play, Square } from "lucide-react";
import { VOICE_PERSONAS, type VoicePersonaPreset } from "../data/voiceLibrary";

interface VoiceLibraryViewProps {
  backendAvailable: boolean;
  onSelectPersona: (persona: VoicePersonaPreset) => void;
  previewingId: string | null;
  playingPreviewId: string | null;
  onPreviewPersona: (persona: VoicePersonaPreset) => void;
}

const CATEGORY_TABS = [
  { id: "all", label: "全部" },
  { id: "dialect", label: "方言特色" },
  { id: "zh", label: "标准普通话" },
] as const;

const GENDER_TABS = ["全部", "女声", "男声", "中性"] as const;

export function VoiceLibraryView({
  backendAvailable,
  onSelectPersona,
  previewingId,
  playingPreviewId,
  onPreviewPersona,
}: VoiceLibraryViewProps) {
  const [category, setCategory] = useState<(typeof CATEGORY_TABS)[number]["id"]>("all");
  const [genderFilter, setGenderFilter] = useState<(typeof GENDER_TABS)[number]>("全部");

  const filtered = VOICE_PERSONAS.filter((item) => {
    const matchCategory = backendAvailable
      ? category === "all" || item.category === category
      : item.category === "zh";
    const matchGender = genderFilter === "全部" || item.genderLabel === genderFilter;
    return matchCategory && matchGender;
  });

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E4E7EC] dark:border-[#263042]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#101828] dark:text-[#F1F5F9]">
            {backendAvailable ? "预设音色与方言库" : "预设音色库"}
          </h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-1">
            {backendAvailable
              ? "标准普通话支持零 Token 浏览器直出，方言特色音色通过后端拟真引擎驱动，点击试听或应用到当前角色。"
              : "基于浏览器在线运行的开源 Kokoro 中文模型，全部音色零 Token 本地合成，点击即可试听或应用到当前角色。"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {backendAvailable && (
            <div className="flex items-center gap-1 p-1 bg-[#EAECF0]/80 dark:bg-[#1B2433] rounded-lg">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    category === tab.id
                      ? "bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] shadow-xs"
                      : "text-[#667085] dark:text-[#94A3B8] hover:text-[#101828] dark:hover:text-[#F1F5F9]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1 p-1 bg-[#EAECF0]/80 dark:bg-[#1B2433] rounded-lg">
            {GENDER_TABS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenderFilter(g)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  genderFilter === g
                    ? "bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] shadow-xs"
                    : "text-[#667085] dark:text-[#94A3B8] hover:text-[#101828] dark:hover:text-[#F1F5F9]"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#131A26] border border-[#E4E7EC] dark:border-[#263042] rounded-xl p-10 text-center">
          <p className="text-sm text-[#475467] dark:text-[#94A3B8]">当前筛选条件下没有匹配音色。</p>
          <button
            type="button"
            onClick={() => {
              setCategory("all");
              setGenderFilter("全部");
            }}
            className="mt-3 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            重置筛选条件
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((persona) => {
            const isLoading = previewingId === persona.id;
            const isPlaying = playingPreviewId === persona.id;
            return (
              <div
                key={persona.id}
                className="bg-white dark:bg-[#131A26] border border-[#E4E7EC] dark:border-[#263042] rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-[#CBD5E1] dark:hover:border-[#3B4963] transition-colors"
              >
                <div>
                  <div className="text-xs text-[#667085] dark:text-[#94A3B8] mb-1.5">
                    <span>{persona.genderLabel}</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{persona.ageLabel}</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{persona.dialectLabel}</span>
                  </div>
                  <h2 className="text-base font-semibold text-[#101828] dark:text-[#F1F5F9]">
                    {persona.name}
                  </h2>
                  <p className="text-sm text-[#475467] dark:text-[#CBD5E1] leading-relaxed mt-1.5">
                    {persona.description}
                  </p>
                  <p className="text-xs text-[#667085] dark:text-[#94A3B8] leading-relaxed mt-3 pt-3 border-t border-[#F2F4F7] dark:border-[#222C3D]">
                    试听台词：“{persona.previewText}”
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onPreviewPersona(persona)}
                    disabled={previewingId !== null && !isLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#344054] dark:text-[#E2E8F0] border border-[#E4E7EC] dark:border-[#334155] hover:bg-[#F9FAFB] dark:hover:bg-[#1B2433] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isPlaying ? (
                      <Square className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    {isLoading ? "生成中" : isPlaying ? "停止" : "试听"}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectPersona(persona)}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    使用此音色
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
