export type Car = {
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
  makerChoices: string[];
  modelChoices: string[];
};

export type Mode = "versus" | "coop";

export type Player = {
  id: string;
  name: string;
  joinedAt: number;
};

export type Answer = {
  maker: string | null;
  model: string | null;
  /** 回答に使った秒数 */
  elapsedMs: number;
};

export type RoundResult = {
  makerOk: boolean;
  modelOk: boolean;
  points: number;
};

export type Phase = "lobby" | "question" | "reveal" | "finished";

export type GameState = {
  phase: Phase;
  mode: Mode;
  totalRounds: number;
  round: number; // 0始まり
  questions: Question[];
  participants: Player[];
  answers: Record<string, Answer>;
  /** 協力モードで仲間に見せる、回答前の選択中の内容 */
  selections: Record<string, { maker: string | null; model: string | null }>;
  results: Record<string, RoundResult>;
  scores: Record<string, number>;
  coopBonus: number;
  /** このクライアントの時計で見た締め切り(送信時は残りミリ秒に変換する) */
  deadline: number;
  /** 状態の版数。古い状態で上書きしないために使う */
  version: number;
};

export const MAX_PLAYERS = 3;
export const QUESTION_MS = 20_000;
export const REVEAL_MS = 4_000;
