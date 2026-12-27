const TONE_MAP: Record<string, [string, string, string, string]> = {
  a: ["ā", "á", "ǎ", "à"],
  e: ["ē", "é", "ě", "è"],
  i: ["ī", "í", "ǐ", "ì"],
  o: ["ō", "ó", "ǒ", "ò"],
  u: ["ū", "ú", "ǔ", "ù"],
  ü: ["ǖ", "ǘ", "ǚ", "ǜ"],
};

const TONE_TO_BASE: Record<string, string> = {};
for (const [base, toned] of Object.entries(TONE_MAP)) {
  for (const ch of toned) {
    TONE_TO_BASE[ch] = base;
  }
}

export const TONE_LABELS: Array<{ tone: 1 | 2 | 3 | 4 | 0; label: string }> = [
  { tone: 1, label: "一声" },
  { tone: 2, label: "二声" },
  { tone: 3, label: "三声" },
  { tone: 4, label: "四声" },
  { tone: 0, label: "轻声" },
];

export function stripTones(syllable: string): string {
  let out = "";
  for (const ch of syllable.toLowerCase()) {
    if (ch === "v") {
      out += "ü";
    } else {
      out += TONE_TO_BASE[ch] ?? ch;
    }
  }
  return out;
}

export function applyToneToSyllable(rawSyllable: string, tone: 1 | 2 | 3 | 4 | 0): string {
  const clean = stripTones(rawSyllable).replace(/[0-5]/g, "");
  if (!clean || tone === 0) return clean;

  const vowelRegex = /[aeiouü]/g;
  const matches = [...clean.matchAll(vowelRegex)];
  if (matches.length === 0) return clean;

  let targetIdx = -1;
  const aIdx = clean.indexOf("a");
  const eIdx = clean.indexOf("e");
  const ouIdx = clean.indexOf("ou");

  if (aIdx !== -1) {
    targetIdx = aIdx;
  } else if (eIdx !== -1) {
    targetIdx = eIdx;
  } else if (ouIdx !== -1) {
    targetIdx = ouIdx;
  } else {
    targetIdx = matches[matches.length - 1].index ?? -1;
  }

  if (targetIdx === -1) return clean;
  const baseChar = clean[targetIdx];
  const replacements = TONE_MAP[baseChar];
  if (!replacements) return clean;
  return `${clean.slice(0, targetIdx)}${replacements[tone - 1]}${clean.slice(targetIdx + 1)}`;
}

export function convertNumberedPinyin(input: string): string {
  return input
    .split(/(\s+)/)
    .map((part) => {
      if (!part.trim()) return part;
      const m = part.match(/^([a-zA-ZüÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+)([0-5])$/);
      if (!m) return part;
      const digit = Number(m[2]);
      const tone = digit === 5 ? 0 : (digit as 0 | 1 | 2 | 3 | 4);
      return applyToneToSyllable(m[1], tone);
    })
    .join("");
}

export function findActiveSyllableRange(
  text: string,
  caretPos: number
): { start: number; end: number; value: string } | null {
  if (!text.trim()) return null;
  const tokens: Array<{ start: number; end: number; value: string }> = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    tokens.push({
      start: match.index,
      end: match.index + match[0].length,
      value: match[0],
    });
  }
  if (tokens.length === 0) return null;

  for (const tok of tokens) {
    if (caretPos >= tok.start && caretPos <= tok.end) {
      return tok;
    }
  }
  const before = [...tokens].reverse().find((t) => t.end <= caretPos);
  return before ?? tokens[tokens.length - 1];
}
