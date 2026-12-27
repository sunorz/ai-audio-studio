import { useMemo, useRef, useState } from "react";
import { Crosshair, Plus, X } from "lucide-react";
import {
  detectPolyphones,
  extractInlineAnchors,
  findPolyphoneEntry,
  type InlineAnchor,
  type PronunciationRule,
} from "../data/voiceLibrary";
import {
  applyToneToSyllable,
  convertNumberedPinyin,
  findActiveSyllableRange,
  stripTones,
  TONE_LABELS,
} from "../utils/pinyin";

interface PronunciationPanelProps {
  text: string;
  rules: PronunciationRule[];
  onChangeRules: (rules: PronunciationRule[]) => void;
  anchorPinyins: Record<string, string>;
  onChangeAnchorPinyin: (anchorKey: string, pinyin: string) => void;
  onLocateAnchor: (anchor: InlineAnchor) => void;
}

function AnchorRow({
  anchor,
  value,
  onChange,
  onLocate,
}: {
  anchor: InlineAnchor;
  value: string;
  onChange: (pinyin: string) => void;
  onLocate: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [caretPos, setCaretPos] = useState(0);

  const entry = useMemo(() => findPolyphoneEntry(anchor.text), [anchor.text]);
  const activeToken = useMemo(
    () => findActiveSyllableRange(value, caretPos),
    [value, caretPos]
  );
  const hasValidVowel = useMemo(() => {
    if (!activeToken) return false;
    return /[aeiouüv]/i.test(stripTones(activeToken.value));
  }, [activeToken]);

  const handleTone = (tone: 1 | 2 | 3 | 4 | 0) => {
    if (!activeToken || !hasValidVowel) return;
    const toned = applyToneToSyllable(activeToken.value, tone);
    const next = `${value.slice(0, activeToken.start)}${toned}${value.slice(activeToken.end)}`;
    const nextCaret = activeToken.start + toned.length;
    onChange(next);
    setCaretPos(nextCaret);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  return (
    <div className="rounded-lg border border-[#E4E7EC] dark:border-[#263042] bg-[#F9FAFB] dark:bg-[#0F1520] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] tabular-nums text-[#667085] dark:text-[#94A3B8] shrink-0">
            #{anchor.index + 1}
          </span>
          <span className="text-xs text-[#667085] dark:text-[#94A3B8] truncate">
            {anchor.before && <span>…{anchor.before}</span>}
            <strong className="mx-0.5 px-1.5 py-0.5 rounded bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 text-[#1D4ED8] dark:text-[#60A5FA] font-semibold">
              {anchor.text}
            </strong>
            {anchor.after && <span>{anchor.after}…</span>}
          </span>
        </div>

        <button
          type="button"
          onClick={onLocate}
          className="inline-flex items-center gap-1 text-[11px] text-[#475467] dark:text-[#CBD5E1] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="在正文中定位此锚点"
        >
          <Crosshair className="w-3 h-3" />
          定位
        </button>
      </div>

      {entry && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#667085] dark:text-[#94A3B8] mr-0.5">常见读音：</span>
          {entry.readings.map((reading) => {
            const active = value === reading.pinyin;
            return (
              <button
                key={reading.pinyin}
                type="button"
                onClick={() => onChange(active ? "" : reading.pinyin)}
                title={`示例：${reading.example}`}
                className={`px-2 py-0.5 rounded text-xs font-mono border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-[#1D4ED8] dark:bg-[#2563EB] border-[#1D4ED8] dark:border-[#2563EB] text-white"
                    : "bg-white dark:bg-[#131A26] border-[#E4E7EC] dark:border-[#334155] text-[#344054] dark:text-[#E2E8F0] hover:border-[#93C5FD] dark:hover:border-[#3B82F6] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA]"
                }`}
              >
                {reading.pinyin}
                <span
                  className={`ml-1 font-sans text-[11px] ${
                    active ? "text-white/85" : "text-[#98A2B3] dark:text-[#64748B]"
                  }`}
                >
                  {reading.example}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => {
            const converted = convertNumberedPinyin(e.target.value);
            onChange(converted);
            setCaretPos(e.target.selectionStart ?? converted.length);
          }}
          onClick={(e) => setCaretPos(e.currentTarget.selectionStart ?? 0)}
          onKeyUp={(e) => setCaretPos(e.currentTarget.selectionStart ?? 0)}
          onSelect={(e) => setCaretPos(e.currentTarget.selectionStart ?? 0)}
          placeholder="手动输入拼音（如 hang / hang2）"
          maxLength={64}
          className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs font-mono rounded-md border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] placeholder:text-[#98A2B3] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
        />
        <div className="flex flex-wrap items-center gap-1">
          {TONE_LABELS.map(({ tone, label }) => {
            const preview =
              activeToken && hasValidVowel
                ? applyToneToSyllable(activeToken.value, tone)
                : null;
            const isCurrent = Boolean(preview) && activeToken?.value === preview;
            return (
              <button
                key={tone}
                type="button"
                onClick={() => handleTone(tone)}
                disabled={!hasValidVowel}
                title={label}
                className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
                  isCurrent
                    ? "bg-[#1D4ED8] dark:bg-[#2563EB] border-[#1D4ED8] dark:border-[#2563EB] text-white"
                    : "bg-white dark:bg-[#131A26] border-[#E4E7EC] dark:border-[#334155] text-[#344054] dark:text-[#E2E8F0] hover:border-[#93C5FD] dark:hover:border-[#3B82F6] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA]"
                }`}
              >
                {preview || label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PronunciationPanel({
  text,
  rules,
  onChangeRules,
  anchorPinyins,
  onChangeAnchorPinyin,
  onLocateAnchor,
}: PronunciationPanelProps) {
  const [termInput, setTermInput] = useState("");
  const [pinyinInput, setPinyinInput] = useState("");
  const [caretPos, setCaretPos] = useState(0);
  const pinyinRef = useRef<HTMLInputElement | null>(null);

  const anchors = useMemo(() => extractInlineAnchors(text), [text]);
  const configuredAnchorCount = useMemo(
    () => anchors.filter((a) => Boolean(anchorPinyins[a.key]?.trim())).length,
    [anchors, anchorPinyins]
  );

  const detected = useMemo(() => detectPolyphones(text.replace(/[{｛}｝]/g, "")), [text]);
  const ruleMap = useMemo(() => {
    const map = new Map<string, PronunciationRule>();
    for (const r of rules) map.set(r.term, r);
    return map;
  }, [rules]);

  const plainText = useMemo(() => text.replace(/[{｛}｝]/g, ""), [text]);
  const activeRulesInText = useMemo(
    () => rules.filter((r) => plainText.includes(r.term)),
    [rules, plainText]
  );

  const activeToken = useMemo(
    () => findActiveSyllableRange(pinyinInput, caretPos),
    [pinyinInput, caretPos]
  );

  const hasValidVowel = useMemo(() => {
    if (!activeToken) return false;
    return /[aeiouüv]/i.test(stripTones(activeToken.value));
  }, [activeToken]);

  const upsertRule = (term: string, pinyin: string) => {
    const cleanTerm = term.trim();
    const cleanPinyin = convertNumberedPinyin(pinyin.trim());
    if (!cleanTerm || !cleanPinyin) return;

    const existing = ruleMap.get(cleanTerm);
    if (existing && existing.pinyin === cleanPinyin) {
      onChangeRules(rules.filter((r) => r.term !== cleanTerm));
      return;
    }

    if (existing) {
      onChangeRules(
        rules.map((r) => (r.term === cleanTerm ? { ...r, pinyin: cleanPinyin } : r))
      );
    } else {
      onChangeRules([
        ...rules,
        {
          id: `${cleanTerm}-${Date.now()}`,
          term: cleanTerm,
          pinyin: cleanPinyin,
        },
      ]);
    }
  };

  const handleApplyTone = (tone: 1 | 2 | 3 | 4 | 0) => {
    if (!activeToken || !hasValidVowel) return;
    const toned = applyToneToSyllable(activeToken.value, tone);
    const next = `${pinyinInput.slice(0, activeToken.start)}${toned}${pinyinInput.slice(activeToken.end)}`;
    const nextCaret = activeToken.start + toned.length;
    setPinyinInput(next);
    setCaretPos(nextCaret);
    requestAnimationFrame(() => {
      const el = pinyinRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!termInput.trim() || !pinyinInput.trim()) return;
    upsertRule(termInput, pinyinInput);
    setTermInput("");
    setPinyinInput("");
    setCaretPos(0);
  };

  const removeRule = (id: string) => {
    onChangeRules(rules.filter((r) => r.id !== id));
  };

  return (
    <div className="bg-white dark:bg-[#131A26] border border-[#E4E7EC] dark:border-[#263042] rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[#101828] dark:text-[#F1F5F9]">
            多音字与读音纠正
          </p>
          <p className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5">
            在正文中用 <span className="font-mono text-[#344054] dark:text-[#E2E8F0]">{"{字词}"}</span> 包裹可按位置一对一纠音；也可直接点击常见多音字或添加全局规则
          </p>
        </div>
        {(configuredAnchorCount > 0 || activeRulesInText.length > 0) && (
          <span className="font-mono text-xs tabular-nums text-[#1D4ED8] dark:text-[#60A5FA] whitespace-nowrap shrink-0">
            {configuredAnchorCount > 0 ? `锚点 ${configuredAnchorCount}/${anchors.length}` : ""}
            {configuredAnchorCount > 0 && activeRulesInText.length > 0 ? " · " : ""}
            {activeRulesInText.length > 0 ? `规则 ${activeRulesInText.length}` : ""}
          </span>
        )}
      </div>

      {anchors.length > 0 ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#344054] dark:text-[#E2E8F0]">
              正文内嵌锚点（逐处独立生效，优先于全局规则）
            </p>
            <span className="font-mono text-[11px] tabular-nums text-[#667085] dark:text-[#94A3B8]">
              共 {anchors.length} 处
            </span>
          </div>
          <div className="space-y-2">
            {anchors.map((anchor) => (
              <AnchorRow
                key={anchor.key}
                anchor={anchor}
                value={anchorPinyins[anchor.key] ?? ""}
                onChange={(val) => onChangeAnchorPinyin(anchor.key, val)}
                onLocate={() => onLocateAnchor(anchor)}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-[#D0D5DD] dark:border-[#334155] bg-[#F9FAFB] dark:bg-[#0F1520] px-3.5 py-2.5 text-xs text-[#667085] dark:text-[#94A3B8]">
          提示：在正文中把易读错的字词用花括号包起来（例如：
          <span className="text-[#344054] dark:text-[#E2E8F0]">
            银{"{行}"}的{"{行}"}长在路上的{"{行}"}人旁
          </span>
          ），这里就会逐一列出并允许分别为每一处指定不同读音。
        </div>
      )}

      {detected.length > 0 && (
        <div className="space-y-2 pt-3 border-t border-[#F2F4F7] dark:border-[#222C3D]">
          <p className="text-xs text-[#667085] dark:text-[#94A3B8]">
            正文中检测到的常见多音字（全局默认）：
          </p>
          <div className="flex flex-wrap gap-2">
            {detected.slice(0, 14).map((entry) => {
              const selected = ruleMap.get(entry.char)?.pinyin;
              return (
                <div
                  key={entry.char}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E4E7EC] dark:border-[#263042] bg-[#F9FAFB] dark:bg-[#0F1520] px-2 py-1"
                >
                  <span className="text-xs font-semibold text-[#101828] dark:text-[#F1F5F9] pr-1 border-r border-[#E4E7EC] dark:border-[#334155]">
                    {entry.char}
                  </span>
                  {entry.readings.map((reading) => {
                    const isActive = selected === reading.pinyin;
                    return (
                      <button
                        key={reading.pinyin}
                        type="button"
                        onClick={() => upsertRule(entry.char, reading.pinyin)}
                        title={`示例：${reading.example}`}
                        className={`px-1.5 py-0.5 rounded text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                          isActive
                            ? "bg-[#1D4ED8] dark:bg-[#2563EB] text-white"
                            : "text-[#475467] dark:text-[#CBD5E1] hover:bg-[#EAECF0] dark:hover:bg-[#1B2433] hover:text-[#101828] dark:hover:text-[#F1F5F9]"
                        }`}
                      >
                        {reading.pinyin}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <form onSubmit={handleAddCustom} className="space-y-2.5 pt-3 border-t border-[#F2F4F7] dark:border-[#222C3D]">
        <p className="text-xs text-[#667085] dark:text-[#94A3B8]">添加全局字词纠音：</p>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
          <input
            type="text"
            value={termInput}
            onChange={(e) => setTermInput(e.target.value)}
            placeholder="字词，如：行长 / 喝彩"
            maxLength={24}
            className="px-3 py-2 text-xs rounded-lg border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] placeholder:text-[#98A2B3] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
          />
          <input
            ref={pinyinRef}
            type="text"
            value={pinyinInput}
            onChange={(e) => {
              const converted = convertNumberedPinyin(e.target.value);
              setPinyinInput(converted);
              setCaretPos(e.target.selectionStart ?? converted.length);
            }}
            onClick={(e) => setCaretPos(e.currentTarget.selectionStart ?? 0)}
            onKeyUp={(e) => setCaretPos(e.currentTarget.selectionStart ?? 0)}
            onSelect={(e) => setCaretPos(e.currentTarget.selectionStart ?? 0)}
            placeholder="输入拼音，如：hang zhang（可用 1-4）"
            maxLength={64}
            className="px-3 py-2 text-xs font-mono rounded-lg border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-[#101828] dark:text-[#F1F5F9] placeholder:text-[#98A2B3] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
          />
          <button
            type="submit"
            disabled={!termInput.trim() || !pinyinInput.trim()}
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/55 disabled:bg-[#F2F4F7] dark:disabled:bg-[#1B2433] disabled:text-[#98A2B3] dark:disabled:text-[#475569] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus className="w-3.5 h-3.5" />
            添加纠音
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#667085] dark:text-[#94A3B8] mr-1 whitespace-nowrap">
            快速选音调：
          </span>
          {TONE_LABELS.map(({ tone, label }) => {
            const preview =
              activeToken && hasValidVowel
                ? applyToneToSyllable(activeToken.value, tone)
                : null;
            const isCurrent = Boolean(preview) && activeToken?.value === preview;
            return (
              <button
                key={tone}
                type="button"
                onClick={() => handleApplyTone(tone)}
                disabled={!hasValidVowel}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                  isCurrent
                    ? "bg-[#1D4ED8] dark:bg-[#2563EB] border-[#1D4ED8] dark:border-[#2563EB] text-white"
                    : "bg-[#F9FAFB] dark:bg-[#0F1520] border-[#E4E7EC] dark:border-[#334155] text-[#344054] dark:text-[#E2E8F0] hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A]/30 hover:border-[#93C5FD] dark:hover:border-[#3B82F6] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA]"
                }`}
              >
                <span>{label}</span>
                {preview && (
                  <span
                    className={`font-mono text-[11px] ${
                      isCurrent ? "text-white/90" : "text-[#667085] dark:text-[#94A3B8]"
                    }`}
                  >
                    {preview}
                  </span>
                )}
              </button>
            );
          })}
          {!hasValidVowel && (
            <span className="text-[11px] text-[#98A2B3] dark:text-[#64748B] ml-1">
              先在拼音框输入字母（如 hang、dao、lv）
            </span>
          )}
        </div>
      </form>

      {rules.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs text-[#667085] dark:text-[#94A3B8]">
            <span>已保存的全局纠音规则（本地保存）</span>
            <button
              type="button"
              onClick={() => onChangeRules([])}
              className="text-[#667085] dark:text-[#94A3B8] hover:text-[#B42318] dark:hover:text-[#F87171] transition-colors cursor-pointer"
            >
              清空全部
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {rules.map((rule) => {
              const inCurrent = plainText.includes(rule.term);
              return (
                <div
                  key={rule.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs ${
                    inCurrent
                      ? "border-[#93C5FD] dark:border-[#3B82F6] bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 text-[#101828] dark:text-[#F1F5F9]"
                      : "border-[#E4E7EC] dark:border-[#263042] bg-white dark:bg-[#0F1520] text-[#667085] dark:text-[#94A3B8]"
                  }`}
                >
                  <span className="font-medium">{rule.term}</span>
                  <span aria-hidden="true" className="text-[#98A2B3] dark:text-[#64748B]">→</span>
                  <span className="font-mono text-[11px]">{rule.pinyin}</span>
                  <button
                    type="button"
                    onClick={() => removeRule(rule.id)}
                    className="ml-0.5 text-[#667085] dark:text-[#94A3B8] hover:text-[#B42318] dark:hover:text-[#F87171] cursor-pointer"
                    aria-label={`移除 ${rule.term}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
