export type PhotoPart = "headlight" | "mirror" | "pillar" | "taillight" | "interior";

export type Crop = {
  part: PhotoPart;
  imageUrl?: string;
  x: number;
  y: number;
};

export type Car = {
  detail?: Crop;
  id: string;
  maker: string;
  model: string;
  imageUrl: string;
  credit?: string | null;
  license?: string | null;
  licenseUrl?: string | null;
  sourceUrl?: string | null;
};

export type Question = {
  car: Car;
  crop?: Crop;
  makerChoices: string[];
  modelChoices: string[];
  choices?: Pick<Car, "maker" | "model">[];
  /** 拡大表示の中心(0〜1)。全員同じ位置を見る */
  focusX: number;
  focusY: number;
};

export type Mode = "versus" | "coop";
export type PhotoMode = "zoom" | "mosaic";
export const REACTIONS = ["👍","👏","😂","😮","🔥","🎉","✌","😠","🤬","💪","😱","👎️","😒","😁"] as const;
export const REPLIES = ["もっかいやる？","次で最後にしよう","Yes","No"] as const;
export type Reaction = (typeof REACTIONS)[number] | (typeof REPLIES)[number];
export const isReply = (value: Reaction) => REPLIES.some(reply => reply === value);

export type Player = {
  id: string;
  name: string;
  joinedAt: number;
};

export type Answer = {
  maker: string | null;
  model: string | null;
  /** 回答に使ったミリ秒 */
  elapsedMs: number;
  /** 使ったヒントの回数 */
  hints: number;
};

export type RoundResult = {
  correct: boolean;
  points: number;
  hints: number;
};

export type Phase = "lobby" | "question" | "reveal" | "finished";

export type ReviewedAnswer = RoundResult & {
  maker: string | null;
  model: string | null;
};

export type GameState = {
  phase: Phase;
  mode: Mode;
  mono?: boolean;
  photoMode?: PhotoMode;
  totalRounds: number;
  round: number; // 0始まり
  questions: Question[];
  participants: Player[];
  answers: Record<string, Answer>;
  /** 協力モードで仲間に見せる、回答前の選択中の内容 */
  selections: Record<string, { maker: string | null; model: string | null }>;
  results: Record<string, RoundResult>;
  review?: Record<number, Record<string, ReviewedAnswer>>;
  scores: Record<string, number>;
  coopBonus: number;
  /** 協力モードで、チームで共有しているヒントの回数(問題ごとにリセット) */
  teamHints: number;
  /** このクライアントの時計で見た締め切り(送信時は残りミリ秒に変換する) */
  deadline: number;
  /** 状態の版数。古い状態で上書きしないために使う */
  version: number;
};

export const MAX_PLAYERS = 3;
export const QUESTION_MS = 20_000;
export const REVEAL_MS = 4_000;

/** ヒントを使うごとの拡大率。最初は ZOOM_LEVELS[0] で、最後は全体表示 */
export const ZOOM_LEVELS = [3, 2, 1.4, 1] as const;
/** ヒントの回数ごとの得点の割合 */
export const HINT_MULTIPLIERS = [1, 0.75, 0.5, 0.3] as const;
export const MAX_HINTS = ZOOM_LEVELS.length - 1;
