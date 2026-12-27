import { useState } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";
import {
  AGE_OPTIONS,
  BASE_VOICES,
  BREATH_LEVEL_LABELS,
  DIALECT_OPTIONS,
  formatPitchLabel,
  GENDER_OPTIONS,
  STYLE_OPTIONS,
  type CharacterTrack,
  type VoiceId,
  type VoiceSettingsState,
} from "../data/voiceLibrary";

interface CharacterSidebarProps {
  tracks: CharacterTrack[];
  activeTrackId: string;
  backendAvailable: boolean;
  onSelectTrack: (id: string) => void;
  onAddTrack: (options?: { name?: string; pitch?: number; speed?: number }) => void;
  onRenameTrack: (id: string, name: string) => void;
  onDeleteTrack: (id: string) => void;
  onUpdateTrackSettings: (id: string, patch: Partial<VoiceSettingsState>) => void;
}

export function CharacterSidebar({
  tracks,
  activeTrackId,
  backendAvailable,
  onSelectTrack,
  onAddTrack,
  onRenameTrack,
  onDeleteTrack,
  onUpdateTrackSettings,
}: CharacterSidebarProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPitch, setNewPitch] = useState(0);
  const [newSpeed, setNewSpeed] = useState(1.0);

  const activeTrack = tracks.find((t) => t.id === activeTrackId) ?? tracks[0];
  if (!activeTrack) return null;

  const settings = activeTrack.settings;
  const isKokoro = !backendAvailable || settings.model === "kokoro-zh";
  const zhDialects = DIALECT_OPTIONS.filter((d) => d.group === "zh");

  const patch = (next: Partial<VoiceSettingsState>) => {
    onUpdateTrackSettings(activeTrack.id, next);
  };

  const confirmAddCharacter = () => {
    const cleaned = newName.trim();
    onAddTrack({ name: cleaned || undefined, pitch: newPitch, speed: newSpeed });
    setNewName("");
    setNewPitch(0);
    setNewSpeed(1.0);
    setIsAdding(false);
  };

  return (
    <aside className="bg-white dark:bg-[#131A26] border border-[#E4E7EC] dark:border-[#263042] rounded-xl p-5 flex flex-col gap-5">
      {/* Character Track Selector */}
      <div className="space-y-3 pb-5 border-b border-[#EAECF0] dark:border-[#222C3D]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#344054] dark:text-[#E2E8F0]">
            角色与独立音轨
          </span>
          <button
            type="button"
            onClick={() => setIsAdding((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            添加角色
          </button>
        </div>

        {isAdding && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              confirmAddCharacter();
            }}
            className="rounded-lg border border-[#BFDBFE] dark:border-[#1E40AF] bg-[#F8FAFF] dark:bg-[#0F172A] p-3 space-y-2.5"
          >
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                maxLength={16}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="输入新角色名（如：老板 / 旁白）"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-[#93C5FD] dark:border-[#3B82F6] bg-white dark:bg-[#131A26] text-[#101828] dark:text-[#F1F5F9] placeholder:text-[#98A2B3] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#1D4ED8] dark:bg-[#2563EB] text-white hover:bg-[#1E40AF] cursor-pointer shrink-0"
                aria-label="确认创建角色"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setNewName("");
                  setNewPitch(0);
                  setNewSpeed(1.0);
                }}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-[#667085] dark:text-[#94A3B8] hover:bg-[#F2F4F7] dark:hover:bg-[#1B2433] cursor-pointer shrink-0"
                aria-label="取消"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between text-[11px] mb-0.5">
                  <span className="text-[#475467] dark:text-[#CBD5E1]">音调</span>
                  <span className="font-mono tabular-nums text-[#1D4ED8] dark:text-[#60A5FA]">
                    {formatPitchLabel(newPitch)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-6}
                  max={6}
                  step={1}
                  value={newPitch}
                  onChange={(e) => setNewPitch(Number(e.target.value))}
                  className="studio-slider"
                  aria-label="新角色音调"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-0.5">
                  <span className="text-[#475467] dark:text-[#CBD5E1]">语速</span>
                  <span className="font-mono tabular-nums text-[#1D4ED8] dark:text-[#60A5FA]">
                    {newSpeed.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.02}
                  value={newSpeed}
                  onChange={(e) => setNewSpeed(Number(e.target.value))}
                  className="studio-slider"
                  aria-label="新角色语速"
                />
              </div>
            </div>
          </form>
        )}

        <div className="flex flex-wrap gap-1.5">
          {tracks.map((track) => {
            const active = track.id === activeTrack.id;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => onSelectTrack(track.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-[#101828] dark:bg-[#2563EB] border-[#101828] dark:border-[#2563EB] text-white"
                    : "bg-[#F9FAFB] dark:bg-[#1B2433] border-[#E4E7EC] dark:border-[#334155] text-[#344054] dark:text-[#E2E8F0] hover:bg-[#F2F4F7] dark:hover:bg-[#253147]"
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: track.color }}
                  aria-hidden="true"
                />
                <span className="max-w-[96px] truncate">{track.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="active-char-name"
            className="text-xs text-[#667085] dark:text-[#94A3B8] whitespace-nowrap shrink-0"
          >
            角色名
          </label>
          <input
            id="active-char-name"
            type="text"
            value={activeTrack.name}
            maxLength={16}
            onChange={(e) => onRenameTrack(activeTrack.id, e.target.value)}
            className="flex-1 min-w-0 px-2.5 py-1.5 text-sm rounded-lg border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] placeholder:text-[#98A2B3] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
            placeholder="输入自定义角色名（如：旁白、主角）"
          />
          {tracks.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteTrack(activeTrack.id)}
              title="删除此角色及对应轨道"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#667085] dark:text-[#94A3B8] hover:text-[#B42318] dark:hover:text-[#F87171] hover:bg-[#FEF3F2] dark:hover:bg-[#7F1D1D]/30 transition-colors cursor-pointer shrink-0"
              aria-label="删除角色"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Engine */}
      <div className="space-y-2 pb-4 border-b border-[#EAECF0] dark:border-[#222C3D]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#344054] dark:text-[#E2E8F0] whitespace-nowrap">
            合成引擎
          </span>
          {backendAvailable ? (
            <div className="flex items-center gap-0.5 p-0.5 bg-[#F2F4F7] dark:bg-[#1B2433] rounded-lg">
              <button
                type="button"
                onClick={() => patch({ model: "kokoro-zh" })}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isKokoro
                    ? "bg-white dark:bg-[#0F172A] text-[#047857] dark:text-[#34D399] shadow-xs"
                    : "text-[#667085] dark:text-[#94A3B8] hover:text-[#101828] dark:hover:text-[#F1F5F9]"
                }`}
              >
                开源免Token
              </button>
              <button
                type="button"
                onClick={() => patch({ model: "gemini-3.8-flash-tts" })}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.model === "gemini-3.8-flash-tts"
                    ? "bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] shadow-xs"
                    : "text-[#667085] dark:text-[#94A3B8] hover:text-[#101828] dark:hover:text-[#F1F5F9]"
                }`}
              >
                拟真声效
              </button>
              <button
                type="button"
                onClick={() => patch({ model: "gemini-3.8-flash-lite-tts" })}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.model === "gemini-3.8-flash-lite-tts"
                    ? "bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] shadow-xs"
                    : "text-[#667085] dark:text-[#94A3B8] hover:text-[#101828] dark:hover:text-[#F1F5F9]"
                }`}
              >
                极速
              </button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-[#047857] dark:text-[#34D399] bg-[#ECFDF5] dark:bg-[#064E3B]/35 border border-[#A7F3D0] dark:border-[#065F46]/60 whitespace-nowrap shrink-0">
              开源免Token · 浏览器直载
            </span>
          )}
        </div>
        {isKokoro && (
          <p className="text-[11px] leading-relaxed text-[#475467] dark:text-[#94A3B8] bg-[#ECFDF5]/80 dark:bg-[#064E3B]/25 border border-[#A7F3D0]/80 dark:border-[#065F46]/60 rounded-lg px-2.5 py-1.5">
            {backendAvailable
              ? "浏览器在线加载 Kokoro 中文模型（零 Token）。支持中英混读、语速、音调与停顿；方言、咳嗽、喘气、悄悄话可切换「拟真声效」。"
              : "浏览器在线加载开源 Kokoro 中文模型，不经过后端、零 Token。支持中英混读、语速、音调与停顿留白。"}
          </p>
        )}
      </div>

      {/* Base Voices */}
      <div className="space-y-2.5 pb-5 border-b border-[#EAECF0] dark:border-[#222C3D]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#344054] dark:text-[#E2E8F0]">
            「{activeTrack.name || "未命名角色"}」基底音色
          </span>
          <span className="text-[11px] text-[#667085] dark:text-[#94A3B8]">独立配置</span>
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {BASE_VOICES.map((voice) => {
            const active = settings.voice === voice.id;
            return (
              <button
                key={voice.id}
                type="button"
                onClick={() => patch({ voice: voice.id as VoiceId })}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer border ${
                  active
                    ? "bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 border-[#93C5FD] dark:border-[#3B82F6] text-[#101828] dark:text-[#F1F5F9]"
                    : "bg-white dark:bg-[#0F172A]/60 border-[#EAECF0] dark:border-[#263042] text-[#344054] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#1B2433]"
                }`}
              >
                <span className="text-sm font-medium whitespace-nowrap">{voice.name}</span>
                <span className="text-xs text-[#667085] dark:text-[#94A3B8] truncate">
                  {voice.trait}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Gender, Age, Dialect, Style (available when backend TTS is connected) */}
      {backendAvailable && (
        <div
          className={`space-y-3 pb-5 border-b border-[#EAECF0] dark:border-[#222C3D] transition-opacity ${
            isKokoro ? "opacity-55" : ""
          }`}
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="char-gender"
                className="block text-xs font-semibold text-[#344054] dark:text-[#E2E8F0] mb-1"
              >
                性别倾向
              </label>
              <select
                id="char-gender"
                value={settings.gender}
                onChange={(e) => patch({ gender: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
              >
                {GENDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="char-age"
                className="block text-xs font-semibold text-[#344054] dark:text-[#E2E8F0] mb-1"
              >
                年龄阶段
              </label>
              <select
                id="char-age"
                value={settings.age}
                onChange={(e) => patch({ age: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
              >
                {AGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="char-dialect"
              className="block text-xs font-semibold text-[#344054] dark:text-[#E2E8F0] mb-1"
            >
              方言与口音
            </label>
            <select
              id="char-dialect"
              value={settings.dialect}
              onChange={(e) => patch({ dialect: e.target.value })}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
            >
              <option value="">无特定方言 / 标准默认</option>
              {zhDialects.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="char-style"
              className="block text-xs font-semibold text-[#344054] dark:text-[#E2E8F0] mb-1"
            >
              情绪与表达风格
            </label>
            <select
              id="char-style"
              value={settings.stylePreset}
              onChange={(e) => patch({ stylePreset: e.target.value })}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
            >
              {STYLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Speed, Pitch, Pause Sliders */}
      <div className={`space-y-3.5 ${backendAvailable ? "pb-5 border-b border-[#EAECF0] dark:border-[#222C3D]" : ""}`}>
        <div>
          <div className="flex items-center justify-between mb-0.5">
            <label
              htmlFor="char-speed"
              className="text-xs font-semibold text-[#344054] dark:text-[#E2E8F0]"
            >
              合成语速
            </label>
            <span className="font-mono text-xs tabular-nums text-[#1D4ED8] dark:text-[#60A5FA]">
              {settings.speed.toFixed(2)}×
            </span>
          </div>
          <input
            id="char-speed"
            type="range"
            min={0.6}
            max={1.6}
            step={0.02}
            value={settings.speed}
            onChange={(e) => patch({ speed: Number(e.target.value) })}
            className="studio-slider"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-0.5">
            <label
              htmlFor="char-pitch"
              className="text-xs font-semibold text-[#344054] dark:text-[#E2E8F0]"
            >
              音调 / 音高
            </label>
            <span className="font-mono text-xs tabular-nums text-[#1D4ED8] dark:text-[#60A5FA]">
              {formatPitchLabel(settings.pitch ?? 0)}
            </span>
          </div>
          <input
            id="char-pitch"
            type="range"
            min={-6}
            max={6}
            step={1}
            value={settings.pitch ?? 0}
            onChange={(e) => patch({ pitch: Number(e.target.value) })}
            className="studio-slider"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-0.5">
            <label
              htmlFor="char-pause"
              className="text-xs font-semibold text-[#344054] dark:text-[#E2E8F0]"
            >
              延长停顿与留白
            </label>
            <span className="font-mono text-xs tabular-nums text-[#1D4ED8] dark:text-[#60A5FA]">
              {settings.pauseLevel.toFixed(2)}×
            </span>
          </div>
          <input
            id="char-pause"
            type="range"
            min={0.5}
            max={2.2}
            step={0.05}
            value={settings.pauseLevel}
            onChange={(e) => patch({ pauseLevel: Number(e.target.value) })}
            className="studio-slider"
          />
        </div>

        {backendAvailable && (
          <div className={`space-y-3 transition-opacity ${isKokoro ? "opacity-55" : ""}`}>
            <div>
              <div className="flex items-center justify-between mb-0.5">
                <label
                  htmlFor="char-breath"
                  className="text-xs font-semibold text-[#344054] dark:text-[#E2E8F0]"
                >
                  自然换气与喘气感
                </label>
                <span className="text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA]">
                  {BREATH_LEVEL_LABELS[settings.breathLevel] ?? "自然换气"}
                </span>
              </div>
              <input
                id="char-breath"
                type="range"
                min={0}
                max={3}
                step={1}
                value={settings.breathLevel}
                onChange={(e) => patch({ breathLevel: Number(e.target.value) })}
                className="studio-slider"
              />
            </div>

            <label className="flex items-start gap-2 cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={settings.autoBreath}
                onChange={(e) => patch({ autoBreath: e.target.checked })}
                className="mt-0.5 w-4 h-4 rounded border-[#D0D5DD] dark:border-[#475569] text-[#1D4ED8] focus:ring-[#1D4ED8]"
              />
              <span className="text-xs text-[#475467] dark:text-[#94A3B8] leading-relaxed">
                句末自动补充轻微换气声（明显喘气及以上生效）
              </span>
            </label>
          </div>
        )}
      </div>

      {/* Custom Vocal Direction (backend TTS only) */}
      {backendAvailable && (
        <div className={`transition-opacity ${isKokoro ? "opacity-55" : ""}`}>
          <label
            htmlFor="char-direction"
            className="block text-xs font-semibold text-[#344054] dark:text-[#E2E8F0] mb-1.5"
          >
            角色声音导演提示（选填）
          </label>
          <textarea
            id="char-direction"
            rows={2}
            value={settings.customDirection}
            onChange={(e) => patch({ customDirection: e.target.value })}
            placeholder="例如：略带疲惫、轻声贴麦、句尾压低带点冷幽默…"
            className="w-full px-3 py-2 text-xs leading-relaxed rounded-lg border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] placeholder:text-[#98A2B3] dark:placeholder:text-[#64748B] resize-none focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
          />
        </div>
      )}
    </aside>
  );
}
