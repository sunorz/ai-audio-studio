export type VoiceId = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";
export type EngineModel =
  | "kokoro-zh"
  | "gemini-3.8-flash-tts"
  | "gemini-3.8-flash-lite-tts";
export type LanguageMode = "auto" | "zh-CN" | "en-US" | "bilingual";
export type SynthesisMode = "single" | "dialogue";

export interface BaseVoiceOption {
  id: VoiceId;
  name: string;
  genderHint: string;
  trait: string;
}

export interface SelectOption {
  value: string;
  label: string;
  group?: "zh" | "en" | "general";
}

export interface PronunciationRule {
  id: string;
  term: string;
  pinyin: string;
}

export interface PolyphoneEntry {
  char: string;
  readings: Array<{ pinyin: string; example: string }>;
}

export interface InlineAnchor {
  key: string;
  index: number;
  text: string;
  before: string;
  after: string;
  matchStart: number;
  matchEnd: number;
}

export interface CharacterTrack {
  id: string;
  name: string;
  color: string;
  volume: number;
  muted: boolean;
  solo: boolean;
  settings: VoiceSettingsState;
}

export interface TimelineClip {
  id: string;
  trackId: string;
  text: string;
  startSec: number;
  trimStartSec: number;
  trimEndSec: number;
  durationSec: number;
  volume: number;
  peaks: number[];
  audioUrl: string;
  audioBlob: Blob;
  modelUsed: string;
  hasExplicitPauses: boolean;
  anchorPinyins: Record<string, string>;
  createdAt: number;
}

export const TRACK_COLORS = [
  "#1D4ED8", // Cobalt
  "#0F766E", // Teal
  "#B45309", // Amber
  "#BE123C", // Rose
  "#4338CA", // Indigo
  "#334155", // Slate
];

export interface VideoSegment {
  id: string;
  name: string;
  url: string;
  durationSec: number;
  hasAudio: boolean;
  color: string;
}

export const VIDEO_SEGMENT_COLORS = [
  "#475569", // Slate
  "#3B82F6", // Blue
  "#0D9488", // Teal
  "#6366F1", // Indigo
  "#D97706", // Amber
  "#64748B", // Cool Slate
];

export interface VoicePersonaPreset {
  id: string;
  name: string;
  category: "zh" | "en" | "dialect" | "bilingual";
  genderLabel: string;
  ageLabel: string;
  dialectLabel: string;
  description: string;
  previewText: string;
  settings: {
    voice: VoiceId;
    language: LanguageMode;
    gender: string;
    age: string;
    dialect: string;
    stylePreset: string;
    speed: number;
    pauseLevel: number;
    breathLevel: number;
    customDirection: string;
  };
}

export interface PerformanceCue {
  id: string;
  label: string;
  insertText: string;
  category: "pause" | "breath" | "vocalfx" | "reaction";
}

export interface NonVerbalFxPreset {
  id: string;
  label: string;
  tag: string;
  description: string;
}

export interface SampleScript {
  id: string;
  label: string;
  mode: SynthesisMode;
  language: LanguageMode;
  text: string;
}

export interface VoiceSettingsState {
  model: EngineModel;
  mode: SynthesisMode;
  language: LanguageMode;
  voice: VoiceId;
  secondaryVoice: VoiceId;
  speakerAName: string;
  speakerBName: string;
  gender: string;
  age: string;
  dialect: string;
  stylePreset: string;
  speed: number;
  pitch: number;
  pauseLevel: number;
  breathLevel: number;
  autoBreath: boolean;
  customDirection: string;
}

export function formatPitchLabel(pitch: number): string {
  if (pitch === 0) return "默认 (0)";
  return pitch > 0 ? `偏高 (+${pitch})` : `偏低 (${pitch})`;
}

export const BASE_VOICES: BaseVoiceOption[] = [
  { id: "Kore", name: "清亮女声", genderHint: "女声基底", trait: "清亮稳健，咬字清晰" },
  { id: "Zephyr", name: "轻柔女声", genderHint: "女声基底", trait: "温和轻柔，呼吸感自然" },
  { id: "Puck", name: "松弛男声", genderHint: "男声基底", trait: "灵动松弛，适合口语叙述" },
  { id: "Charon", name: "低沉男声", genderHint: "男声基底", trait: "低沉克制，叙述质感厚实" },
  { id: "Fenrir", name: "饱满男声", genderHint: "男声基底", trait: "有力饱满，情绪张力突出" },
];

export const GENDER_OPTIONS: SelectOption[] = [
  { value: "", label: "跟随音色默认" },
  { value: "warm female voice", label: "女声" },
  { value: "natural male voice", label: "男声" },
  { value: "soft androgynous gender-neutral voice", label: "中性声线" },
];

export const AGE_OPTIONS: SelectOption[] = [
  { value: "", label: "默认青年" },
  { value: "young child around 7-9 years old, bright and innocent", label: "儿童（7–9岁）" },
  { value: "energetic teenager around 15-17 years old", label: "少年（15–17岁）" },
  { value: "young adult in their mid 20s", label: "青年（20–30岁）" },
  { value: "mature adult in their 40s, grounded and composed", label: "中年（35–50岁）" },
  { value: "elderly speaker in their late 60s or 70s, slightly weathered and warm", label: "老年（65岁以上）" },
];

export const DIALECT_OPTIONS: SelectOption[] = [
  { value: "", label: "无特定方言 / 标准默认", group: "general" },
  { value: "Standard Mainland Mandarin Chinese (普通话)", label: "标准普通话", group: "zh" },
  { value: "Authentic Sichuanese Chinese dialect (四川话, relaxed Chengdu intonation and cadence)", label: "四川话（成都味）", group: "zh" },
  { value: "Authentic Cantonese (粤语 / 香港白话 pronunciation and natural cadence)", label: "粤语（白话）", group: "zh" },
  { value: "Authentic Northeastern Mandarin (东北话, bold humorous inflection and erhuayin)", label: "东北话（爽朗）", group: "zh" },
  { value: "Authentic Taiwanese Mandarin (台湾腔, soft gentle terminal particles and warm cadence)", label: "台湾腔（温柔）", group: "zh" },
  { value: "Beijing Mandarin accent (北京话, distinct erhua and casual hutong rhythm)", label: "北京话（京腔）", group: "zh" },
  { value: "Shanghainese-accented Mandarin (上海话 / 沪普, crisp melodic pitch)", label: "上海话 / 沪普", group: "zh" },
  { value: "Henan Mandarin dialect (河南话, warm down-to-earth tone)", label: "河南话（中原腔）", group: "zh" },
  { value: "Shaanxi Mandarin dialect (陕西话, hearty Qinqiang-tinged cadence)", label: "陕西话（关中腔）", group: "zh" },
  { value: "Hunanese-accented Mandarin (湖南塑普, lively rhythmic tone)", label: "湖南塑普", group: "zh" },
];

export const STYLE_OPTIONS: SelectOption[] = [
  { value: "Natural everyday storytelling, relaxed and genuine", label: "自然日常" },
  { value: "Deadpan American humor, understated and dryly witty", label: "冷幽默叙述" },
  { value: "Intimate late-night podcast host, close to the mic and reflective", label: "深夜电台" },
  { value: "Warm, gentle, comforting narration with soft vocal fry", label: "温柔治愈" },
  { value: "Lively casual chat with authentic conversational rhythm", label: "播客闲聊" },
  { value: "Crisp professional documentary narrator with poised gravitas", label: "纪录片旁白" },
  { value: "Clear authoritative news anchor", label: "新闻播报" },
  { value: "Hushed suspenseful storyteller building quiet tension", label: "悬疑低语" },
  { value: "Breathless and panting heavily while speaking, short gasped phrases between rapid audible chest inhales, as if exhausted or just finished running", label: "喘气说话" },
  { value: "Soft intimate whisper close to the microphone, airy hushed unvoiced tone with delicate breath texture, like sharing a secret", label: "悄悄话 / 耳语" },
  { value: "Energetic, expressive commercial voiceover", label: "广告激情" },
];

export const PERFORMANCE_CUES: PerformanceCue[] = [
  { id: "p-short", label: "短停顿 0.4s", insertText: " [停顿 0.4s] ", category: "pause" },
  { id: "p-med", label: "停顿 0.8s", insertText: " [停顿 0.8s] ", category: "pause" },
  { id: "p-long", label: "长停顿 1.5s", insertText: " [停顿 1.5s] ", category: "pause" },
  { id: "p-xlong", label: "留白 2.5s", insertText: " [停顿 2.5s] ", category: "pause" },
  { id: "b-breath", label: "换气", insertText: " <breath> ", category: "breath" },
  { id: "b-gasp", label: "轻喘", insertText: " <gasp> ", category: "breath" },
  { id: "b-sigh", label: "叹气", insertText: " <sigh> ", category: "breath" },
  { id: "v-cough", label: "咳嗽", insertText: " <cough> ", category: "vocalfx" },
  { id: "v-sneeze", label: "打喷嚏", insertText: " <sneeze> ", category: "vocalfx" },
  { id: "v-clear", label: "清嗓子", insertText: " <clear_throat> ", category: "vocalfx" },
  { id: "v-sob", label: "抽泣", insertText: " <sob> ", category: "vocalfx" },
  { id: "v-wail", label: "哀嚎", insertText: " <wail> ", category: "vocalfx" },
  { id: "v-chuckle", label: "轻笑", insertText: " <chuckle> ", category: "vocalfx" },
  { id: "v-laugh", label: "大笑", insertText: " <laugh> ", category: "vocalfx" },
  { id: "v-pain", label: "受伤痛呼", insertText: " <pain> ", category: "vocalfx" },
  { id: "r-mhm", label: "附和 |嗯|", insertText: " |嗯| ", category: "reaction" },
  { id: "r-yes", label: "附和 |对|", insertText: " |对| ", category: "reaction" },
];

export const NON_VERBAL_FX: NonVerbalFxPreset[] = [
  { id: "fx-cough", label: "咳嗽", tag: "<cough>", description: "真实干咳或闷咳两声" },
  { id: "fx-sneeze", label: "打喷嚏", tag: "<sneeze>", description: "急吸气后自然打喷嚏" },
  { id: "fx-clear", label: "清嗓子", tag: "<clear_throat>", description: "轻咳振声清喉咙" },
  { id: "fx-sigh", label: "叹气", tag: "<sigh>", description: "明显长呼气叹息" },
  { id: "fx-wail", label: "哀嚎", tag: "<wail>", description: "痛苦或崩溃的声带长嚎" },
  { id: "fx-sob", label: "抽泣", tag: "<sob>", description: "带颤音吸鼻的啜泣声" },
  { id: "fx-laugh", label: "大笑", tag: "<laugh>", description: "放声开怀大笑" },
  { id: "fx-pain", label: "受伤", tag: "<pain>", description: "受击闷哼与吃痛抽气" },
];

export const BREATH_LEVEL_LABELS = ["克制干净", "自然换气", "明显喘气", "极近麦呼吸"];

export const DEFAULT_SETTINGS: VoiceSettingsState = {
  model: "kokoro-zh",
  mode: "single",
  language: "auto",
  voice: "Puck",
  secondaryVoice: "Kore",
  speakerAName: "林晨",
  speakerBName: "小雨",
  gender: "natural male voice",
  age: "young adult in their mid 20s",
  dialect: "Standard Mainland Mandarin Chinese (普通话)",
  stylePreset: "Natural everyday storytelling, relaxed and genuine",
  speed: 0.96,
  pitch: 0,
  pauseLevel: 1.25,
  breathLevel: 2,
  autoBreath: false,
  customDirection: "",
};

export const SAMPLE_SCRIPTS: SampleScript[] = [
  {
    id: "morning-bakery",
    label: "清晨日常",
    mode: "single",
    language: "auto",
    text: "早晨七点半，街角的面包店刚掀开卷帘门。[停顿 0.6s] 热腾腾的黄油香气顺着风飘过半条马路。老板娘一边擦拭玻璃柜台，一边笑着对早起的通勤族说：今天第一炉可颂刚刚出炉，赶时间的话直接拿袋子装好就行。",
  },
  {
    id: "city-walk",
    label: "旅行随笔",
    mode: "single",
    language: "auto",
    text: "顺着石板路一直往坡上走，人声很快就被老槐树的叶子挡在了后面。[停顿 0.8s] 墙根下趴着一只晒太阳的橘猫，连有人走近也懒得抬一下眼皮。坐在台阶上歇口气，忽然觉得旅行最舒服的时刻，其实根本不用赶什么景点。",
  },
  {
    id: "bilingual-studio",
    label: "混写口播",
    mode: "single",
    language: "auto",
    text: "今天我们在 studio 里测试一套全新的 workflow。[停顿 0.5s] 只要把语速稍微放慢一点，在重点信息前面留出一两拍自然停顿，整段 voiceover 的质感就会立刻从播报感切换到真实聊天的松弛状态。",
  },
  {
    id: "evening-radio",
    label: "深夜独白",
    mode: "single",
    language: "auto",
    text: "十一点过后，地铁车厢里终于空了下来。[停顿 0.9s] 玻璃窗映出每个人略显疲惫的轮廓，耳机里循环着一首听了很久的老歌。其实今天没做完的事情，大可以留到明天再处理，现在最重要的是安心回家睡一觉。",
  },
  {
    id: "science-doc",
    label: "纪录旁白",
    mode: "single",
    language: "auto",
    text: "在海平面以下两千米的深处，阳光早已彻底消失。[停顿 0.7s] 这里的温度常年徘徊在两摄氏度左右，水压足以轻易压扁普通钢铁。然而，就在这样看似荒芜的黑暗世界里，依然演化出了能够自行发光的奇妙生命。",
  },
  {
    id: "anchor-polyphone",
    label: "多音字示例",
    mode: "single",
    language: "auto",
    text: "他在银{行}门口等了很久，终于等到朋友推着自{行}车赶来。[停顿 0.5s] 两人商量着先把{重}要的文件{重}新整理一遍，趁着天色还{好}，赶紧出发去办下一件事。",
  },
  {
    id: "podcast-dialogue",
    label: "双人播客",
    mode: "dialogue",
    language: "auto",
    text: "林晨: 欢迎回来！今天想跟你聊一个特别常见的话题，你平时剪视频会先铺画面还是先配音？\n小雨: 我一般先把节奏和旁白定下来，画面卡点顺着语气走会省力很多。\n林晨: 难怪你做的片子听起来特别顺耳，回头我也试试这个方法。",
  },
  {
    id: "office-dialogue",
    label: "日常对话",
    mode: "dialogue",
    language: "auto",
    text: "林晨: 周末打算去爬山吗？看天气预报这周六难得是个大晴天。\n小雨: 我查了一下路线，那条环线大概得走三个小时，得早点出门避开人流。\n林晨: 没问题，那我带两瓶水再顺路买点饭团，八点半地铁口见！",
  },
];

export const VOICE_PERSONAS: VoicePersonaPreset[] = [
  {
    id: "zh-latenight-elder",
    name: "深夜电台老者",
    category: "zh",
    genderLabel: "男声",
    ageLabel: "老年",
    dialectLabel: "标准普通话",
    description: "沙哑低沉、留白舒缓，带自然呼吸起伏，适合散文朗读与人物独白。",
    previewText: "窗外的雨停了。[停顿 0.6s] 人这一辈子啊，有些话，慢一点说，反而更清楚。",
    settings: {
      voice: "Charon",
      language: "zh-CN",
      gender: "natural male voice",
      age: "elderly speaker in their late 60s or 70s, slightly weathered and warm",
      dialect: "Standard Mainland Mandarin Chinese (普通话)",
      stylePreset: "Intimate late-night podcast host, close to the mic and reflective",
      speed: 0.82,
      pauseLevel: 1.65,
      breathLevel: 3,
      customDirection: "Rich vocal texture, calm breathing between clauses.",
    },
  },
  {
    id: "dialect-chengdu",
    name: "成都川话姑娘",
    category: "dialect",
    genderLabel: "女声",
    ageLabel: "青年",
    dialectLabel: "四川话",
    description: "巴适松弛的成都语调，自然带点笑意与轻换气，适合日常分享和美食探店。",
    previewText: "今天太阳巴适得很嘛！<laugh> 等哈儿切公园走一圈，找个坝坝茶坐起摆龙门阵。",
    settings: {
      voice: "Zephyr",
      language: "zh-CN",
      gender: "warm female voice",
      age: "young adult in their mid 20s",
      dialect: "Authentic Sichuanese Chinese dialect (四川话, relaxed Chengdu intonation and cadence)",
      stylePreset: "Lively casual chat with authentic conversational rhythm",
      speed: 0.98,
      pauseLevel: 1.0,
      breathLevel: 2,
      customDirection: "Authentic Chengdu phrasing, cheerful natural tone.",
    },
  },
  {
    id: "dialect-cantonese",
    name: "港风粤语大叔",
    category: "dialect",
    genderLabel: "男声",
    ageLabel: "中年",
    dialectLabel: "粤语",
    description: "地道的香港白话腔调，沉稳带市井烟火气，适合故事解说与电影独白。",
    previewText: "唔使急，慢慢嚟。<breath> 趁今日天气咁好，不如落海边行个圈，吹下海风轻松下。",
    settings: {
      voice: "Charon",
      language: "zh-CN",
      gender: "natural male voice",
      age: "mature adult in their 40s, grounded and composed",
      dialect: "Authentic Cantonese (粤语 / 香港白话 pronunciation and natural cadence)",
      stylePreset: "Natural everyday storytelling, relaxed and genuine",
      speed: 0.94,
      pauseLevel: 1.15,
      breathLevel: 2,
      customDirection: "Street-smart Hong Kong uncle vibe.",
    },
  },
  {
    id: "dialect-dongbei",
    name: "东北爽朗大哥",
    category: "dialect",
    genderLabel: "男声",
    ageLabel: "中年",
    dialectLabel: "东北话",
    description: "自带喜剧节奏与儿化音，换气干脆响亮，最适合吐槽段子与短视频解说。",
    previewText: "哎妈呀，这天儿真凉快啊！<laugh> 晚上咱整点热乎的，搁院子里唠会嗑，多带劲！",
    settings: {
      voice: "Fenrir",
      language: "zh-CN",
      gender: "natural male voice",
      age: "mature adult in their 40s, grounded and composed",
      dialect: "Authentic Northeastern Mandarin (东北话, bold humorous inflection and erhuayin)",
      stylePreset: "Lively casual chat with authentic conversational rhythm",
      speed: 1.08,
      pauseLevel: 0.95,
      breathLevel: 2,
      customDirection: "Generous humor, punchy emphasis.",
    },
  },
  {
    id: "dialect-taiwan",
    name: "台湾温柔女声",
    category: "dialect",
    genderLabel: "女声",
    ageLabel: "青年",
    dialectLabel: "台湾腔",
    description: "轻柔细腻、尾音微扬，近麦呼吸感真实，适合播客、有声书和治愈内容。",
    previewText: "今天的晚风好舒服哦，刚刚在转角看到一只超可爱的小猫。<breath> 晚安，希望你也有美好的一天。",
    settings: {
      voice: "Zephyr",
      language: "zh-CN",
      gender: "warm female voice",
      age: "young adult in their mid 20s",
      dialect: "Authentic Taiwanese Mandarin (台湾腔, soft gentle terminal particles and warm cadence)",
      stylePreset: "Warm, gentle, comforting narration with soft vocal fry",
      speed: 0.9,
      pauseLevel: 1.3,
      breathLevel: 2,
      customDirection: "Soft delicate breaths, intimate podcast closeness.",
    },
  },
  {
    id: "dialect-beijing",
    name: "北京胡同侃爷",
    category: "dialect",
    genderLabel: "男声",
    ageLabel: "中年",
    dialectLabel: "北京话",
    description: "浓厚京片子味与儿化音，慵懒幽默、张弛有度，适合评书式叙述。",
    previewText: "您猜怎么着？<breath> 今儿一早胡同口的大槐树全开了，风一吹，满院子都是清香味儿。",
    settings: {
      voice: "Puck",
      language: "zh-CN",
      gender: "natural male voice",
      age: "mature adult in their 40s, grounded and composed",
      dialect: "Beijing Mandarin accent (北京话, distinct erhua and casual hutong rhythm)",
      stylePreset: "Natural everyday storytelling, relaxed and genuine",
      speed: 0.98,
      pauseLevel: 1.2,
      breathLevel: 2,
      customDirection: "Classic Beijing dry humor and airy cadence.",
    },
  },
  {
    id: "zh-child-story",
    name: "童话小童音",
    category: "zh",
    genderLabel: "中性",
    ageLabel: "儿童",
    dialectLabel: "标准普通话",
    description: "清脆明亮的儿童声线，语调灵动好奇，适合绘本故事与动画角色配音。",
    previewText: "哇！[停顿 0.4s] 你快看那片云，好像一只长着大耳朵的白色小兔子正在慢慢飞过去呢！",
    settings: {
      voice: "Zephyr",
      language: "zh-CN",
      gender: "soft androgynous gender-neutral voice",
      age: "young child around 7-9 years old, bright and innocent",
      dialect: "Standard Mainland Mandarin Chinese (普通话)",
      stylePreset: "Natural everyday storytelling, relaxed and genuine",
      speed: 1.0,
      pauseLevel: 1.15,
      breathLevel: 2,
      customDirection: "Playful innocent curiosity, light giggly warmth.",
    },
  },
  {
    id: "bilingual-creator",
    name: "播客女主播",
    category: "zh",
    genderLabel: "女声",
    ageLabel: "青年",
    dialectLabel: "标准普通话",
    description: "吐字利落、节奏明快，遇上夹杂英文词句也能用自然的语气顺畅带过。",
    previewText: "好的配音不只是读字。[停顿 0.5s] 真正的质感，藏在每一个刚刚好的停顿和节奏里。",
    settings: {
      voice: "Kore",
      language: "auto",
      gender: "warm female voice",
      age: "young adult in their mid 20s",
      dialect: "Standard Mainland Mandarin Chinese (普通话)",
      stylePreset: "Lively casual chat with authentic conversational rhythm",
      speed: 1.0,
      pauseLevel: 1.15,
      breathLevel: 1,
      customDirection: "Keep one consistent warm conversational persona.",
    },
  },
  {
    id: "zh-relaxed-male",
    name: "松弛青年男声",
    category: "zh",
    genderLabel: "男声",
    ageLabel: "青年",
    dialectLabel: "标准普通话",
    description: "轻松自然的口语叙述感，语速轻快不紧绷，适合日常 vlog、口播与播客对话。",
    previewText: "今天试了一下新的录音流程，[停顿 0.4s] 只要把节奏放松一点，听起来就会顺耳很多。",
    settings: {
      voice: "Puck",
      language: "auto",
      gender: "natural male voice",
      age: "young adult in their mid 20s",
      dialect: "Standard Mainland Mandarin Chinese (普通话)",
      stylePreset: "Natural everyday storytelling, relaxed and genuine",
      speed: 0.98,
      pauseLevel: 1.15,
      breathLevel: 1,
      customDirection: "Casual friendly pacing.",
    },
  },
  {
    id: "zh-doc-male",
    name: "饱满解说男声",
    category: "zh",
    genderLabel: "男声",
    ageLabel: "中年",
    dialectLabel: "标准普通话",
    description: "声线浑厚有力、吐字干脆，适合科普解说、纪录片旁白与重点信息发布。",
    previewText: "在海平面以下两千米的深处，[停顿 0.6s] 阳光彻底消失，却依然孕育着神奇的生命。",
    settings: {
      voice: "Fenrir",
      language: "zh-CN",
      gender: "natural male voice",
      age: "mature adult in their 40s, grounded and composed",
      dialect: "Standard Mainland Mandarin Chinese (普通话)",
      stylePreset: "Crisp professional documentary narrator with poised gravitas",
      speed: 0.94,
      pauseLevel: 1.25,
      breathLevel: 1,
      customDirection: "Steady clear documentary pacing.",
    },
  },
  {
    id: "zh-gentle-female",
    name: "轻柔治愈女声",
    category: "zh",
    genderLabel: "女声",
    ageLabel: "青年",
    dialectLabel: "标准普通话",
    description: "温和柔缓、舒展自然，适合睡前故事、散文朗读与温暖治愈系短视频。",
    previewText: "晚风轻轻吹过窗台，[停顿 0.6s] 今天没做完的事情，就安心留到明天再处理吧。",
    settings: {
      voice: "Zephyr",
      language: "zh-CN",
      gender: "warm female voice",
      age: "young adult in their mid 20s",
      dialect: "Standard Mainland Mandarin Chinese (普通话)",
      stylePreset: "Warm, gentle, comforting narration with soft vocal fry",
      speed: 0.92,
      pauseLevel: 1.3,
      breathLevel: 1,
      customDirection: "Soft comforting narration.",
    },
  },
  {
    id: "dialect-shaanxi",
    name: "关中陕西腔",
    category: "dialect",
    genderLabel: "男声",
    ageLabel: "中年",
    dialectLabel: "陕西话",
    description: "淳厚豪爽的关中口音，节奏稳重有劲，非常适合地方故事和幽默旁白。",
    previewText: "今儿这城墙上的风真嫽扎咧！<breath> 顺着马道溜达一圈，看太阳落下去美得很。",
    settings: {
      voice: "Fenrir",
      language: "zh-CN",
      gender: "natural male voice",
      age: "mature adult in their 40s, grounded and composed",
      dialect: "Shaanxi Mandarin dialect (陕西话, hearty Qinqiang-tinged cadence)",
      stylePreset: "Natural everyday storytelling, relaxed and genuine",
      speed: 0.96,
      pauseLevel: 1.1,
      breathLevel: 2,
      customDirection: "Earthy warmth and steady humor.",
    },
  },
];

export const POLYPHONE_ENTRIES: PolyphoneEntry[] = [
  { char: "行", readings: [{ pinyin: "xíng", example: "行走" }, { pinyin: "háng", example: "银行" }] },
  { char: "重", readings: [{ pinyin: "zhòng", example: "重要" }, { pinyin: "chóng", example: "重新" }] },
  { char: "长", readings: [{ pinyin: "cháng", example: "很长" }, { pinyin: "zhǎng", example: "长大" }] },
  { char: "倒", readings: [{ pinyin: "dào", example: "倒水" }, { pinyin: "dǎo", example: "倒下" }] },
  { char: "得", readings: [{ pinyin: "dé", example: "得到" }, { pinyin: "děi", example: "必须得" }, { pinyin: "de", example: "写得好" }] },
  { char: "乐", readings: [{ pinyin: "lè", example: "快乐" }, { pinyin: "yuè", example: "音乐" }] },
  { char: "调", readings: [{ pinyin: "tiáo", example: "调整" }, { pinyin: "diào", example: "声调" }] },
  { char: "只", readings: [{ pinyin: "zhǐ", example: "只有" }, { pinyin: "zhī", example: "一只" }] },
  { char: "发", readings: [{ pinyin: "fā", example: "出发" }, { pinyin: "fà", example: "头发" }] },
  { char: "为", readings: [{ pinyin: "wèi", example: "因为" }, { pinyin: "wéi", example: "成为" }] },
  { char: "好", readings: [{ pinyin: "hǎo", example: "很好" }, { pinyin: "hào", example: "爱好" }] },
  { char: "觉", readings: [{ pinyin: "jué", example: "觉得" }, { pinyin: "jiào", example: "睡觉" }] },
  { char: "还", readings: [{ pinyin: "hái", example: "还有" }, { pinyin: "huán", example: "归还" }] },
  { char: "差", readings: [{ pinyin: "chà", example: "太差" }, { pinyin: "chā", example: "差别" }, { pinyin: "chāi", example: "出差" }] },
  { char: "喝", readings: [{ pinyin: "hē", example: "喝水" }, { pinyin: "hè", example: "喝彩" }] },
  { char: "数", readings: [{ pinyin: "shù", example: "数字" }, { pinyin: "shǔ", example: "数数" }] },
  { char: "转", readings: [{ pinyin: "zhuǎn", example: "转弯" }, { pinyin: "zhuàn", example: "旋转" }] },
  { char: "干", readings: [{ pinyin: "gān", example: "干净" }, { pinyin: "gàn", example: "干活" }] },
  { char: "间", readings: [{ pinyin: "jiān", example: "中间" }, { pinyin: "jiàn", example: "间隔" }] },
  { char: "藏", readings: [{ pinyin: "cáng", example: "隐藏" }, { pinyin: "zàng", example: "西藏" }] },
  { char: "落", readings: [{ pinyin: "luò", example: "落下" }, { pinyin: "là", example: "落东西" }] },
  { char: "血", readings: [{ pinyin: "xiě", example: "流血" }, { pinyin: "xuè", example: "血压" }] },
  { char: "率", readings: [{ pinyin: "lǜ", example: "效率" }, { pinyin: "shuài", example: "率领" }] },
  { char: "模", readings: [{ pinyin: "mó", example: "模型" }, { pinyin: "mú", example: "模样" }] },
  { char: "冲", readings: [{ pinyin: "chōng", example: "冲刺" }, { pinyin: "chòng", example: "冲着" }] },
  { char: "供", readings: [{ pinyin: "gōng", example: "提供" }, { pinyin: "gòng", example: "供品" }] },
  { char: "强", readings: [{ pinyin: "qiáng", example: "强大" }, { pinyin: "qiǎng", example: "勉强" }, { pinyin: "jiàng", example: "倔强" }] },
  { char: "系", readings: [{ pinyin: "xì", example: "关系" }, { pinyin: "jì", example: "系鞋带" }] },
  { char: "角", readings: [{ pinyin: "jiǎo", example: "角落" }, { pinyin: "jué", example: "角色" }] },
  { char: "盛", readings: [{ pinyin: "shèng", example: "盛大" }, { pinyin: "chéng", example: "盛饭" }] },
  { char: "传", readings: [{ pinyin: "chuán", example: "传递" }, { pinyin: "zhuàn", example: "自传" }] },
  { char: "看", readings: [{ pinyin: "kàn", example: "看见" }, { pinyin: "kān", example: "看守" }] },
  { char: "着", readings: [{ pinyin: "zhe", example: "看着" }, { pinyin: "zháo", example: "着急" }, { pinyin: "zhuó", example: "着陆" }] },
  { char: "处", readings: [{ pinyin: "chǔ", example: "处理" }, { pinyin: "chù", example: "到处" }] },
  { char: "弹", readings: [{ pinyin: "tán", example: "弹琴" }, { pinyin: "dàn", example: "子弹" }] },
  { char: "了", readings: [{ pinyin: "le", example: "走了" }, { pinyin: "liǎo", example: "了解" }] },
  { char: "中", readings: [{ pinyin: "zhōng", example: "中间" }, { pinyin: "zhòng", example: "打中" }] },
  { char: "薄", readings: [{ pinyin: "báo", example: "薄片" }, { pinyin: "bó", example: "微薄" }] },
  { char: "背", readings: [{ pinyin: "bēi", example: "背负" }, { pinyin: "bèi", example: "后背" }] },
  { char: "种", readings: [{ pinyin: "zhǒng", example: "一种" }, { pinyin: "zhòng", example: "种地" }] },
];

export function detectPolyphones(text: string): PolyphoneEntry[] {
  if (!text) return [];
  const seen = new Set<string>();
  const results: PolyphoneEntry[] = [];
  for (const entry of POLYPHONE_ENTRIES) {
    if (text.includes(entry.char) && !seen.has(entry.char)) {
      seen.add(entry.char);
      results.push(entry);
    }
  }
  return results;
}

function cleanSnippet(raw: string): string {
  return raw
    .replace(/\[(?:停顿|短停顿|长停顿|超长停顿|pause)[^\]]*\]/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/[{｛}｝]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractInlineAnchors(text: string): InlineAnchor[] {
  if (!text) return [];
  const regex = /[{｛]([^{}｛｝\r\n]{1,24})[}｝]/g;
  const anchors: InlineAnchor[] = [];
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    const inner = match[1].trim();
    if (!inner) continue;
    const rawBefore = text.slice(Math.max(0, match.index - 12), match.index);
    const rawAfter = text.slice(match.index + match[0].length, match.index + match[0].length + 12);
    const before = cleanSnippet(rawBefore).slice(-5);
    const after = cleanSnippet(rawAfter).slice(0, 5);
    anchors.push({
      key: `${idx}:${inner}`,
      index: idx,
      text: inner,
      before,
      after,
      matchStart: match.index,
      matchEnd: match.index + match[0].length,
    });
    idx++;
  }

  return anchors;
}

export function findPolyphoneEntry(term: string): PolyphoneEntry | undefined {
  return POLYPHONE_ENTRIES.find((entry) => entry.char === term);
}

