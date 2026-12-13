import {
  HINT_MULTIPLIERS,
  MAX_HINTS,
  QUESTION_MS,
  REVEAL_MS,
  type Answer,
  type Car,
  type GameState,
  type Mode,
  type PhotoMode,
  type Player,
  type Question,
  type RoundResult,
} from "./types";
import { fallbackCrops } from "./photos";
import { similarity } from "./carChoices";

export const MAKER_POINTS = 100;
export const MODEL_POINTS = 200;
export const SPEED_BONUS_MAX = 100;
export const COOP_ALL_CORRECT_BONUS = 100;

export function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function makeQuestions(cars: Car[], rounds: number): Question[] {
  if (rounds < 1) return [];
  const questions: Question[] = [];
  for (const car of shuffle(cars)) {
    const options = [car];
    const candidates = shuffle(cars)
      .map((candidate) => ({ candidate, score: similarity(car, candidate) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score);
    for (const { candidate } of candidates) {
      if (options.some((option) => option.maker === candidate.maker || option.model === candidate.model)) continue;
      options.push(candidate);
      if (options.length === 4) break;
    }
    if (options.length !== 4) continue;
    const [crop] = shuffle(fallbackCrops(car.imageUrl));
    const choices = shuffle(options.map(({ maker, model }) => ({ maker, model })));
    questions.push({
      car,
      crop,
      choices,
      makerChoices: shuffle(options.map((option) => option.maker)),
      modelChoices: shuffle(options.map((option) => option.model)),
      focusX: crop.x,
      focusY: crop.y,
    });
    if (questions.length >= rounds) break;
  }
  return questions;
}

export function initialState(): GameState {
  return {
    phase: "lobby",
    mode: "versus",
    photoMode: "zoom",
    totalRounds: 10,
    round: 0,
    questions: [],
    participants: [],
    answers: {},
    selections: {},
    results: {},
    review: {},
    scores: {},
    coopBonus: 0,
    teamHints: 0,
    deadline: 0,
    version: 0,
  };
}

export function startGame(
  prev: GameState,
  opts: { mode: Mode; photoMode?: PhotoMode; questions: Question[]; players: Player[]; now: number },
): GameState {
  const { questions } = opts;
  return {
    ...initialState(),
    phase: "question",
    mode: opts.mode,
    photoMode: opts.photoMode ?? "zoom",
    totalRounds: questions.length,
    questions,
    participants: opts.players,
    scores: Object.fromEntries(opts.players.map((p) => [p.id, 0])),
    deadline: opts.now + QUESTION_MS,
    version: prev.version + 1,
  };
}

export function scoreAnswer(q: Question, a: Answer | undefined, mode: Mode): RoundResult {
  const makerOk = !!a && a.maker === q.car.maker;
  const modelOk = !!a && a.model === q.car.model;
  const hints = clampHints(a?.hints ?? 0);
  let points = (makerOk ? MAKER_POINTS : 0) + (modelOk ? MODEL_POINTS : 0);
  if (mode === "versus" && makerOk && modelOk && a) {
    const remain = Math.max(0, QUESTION_MS - a.elapsedMs);
    points += Math.round((SPEED_BONUS_MAX * remain) / QUESTION_MS);
  }
  return { makerOk, modelOk, hints, points: Math.round(points * HINT_MULTIPLIERS[hints]) };
}

export function clampHints(n: number): number {
  return Math.min(MAX_HINTS, Math.max(0, Math.floor(Number.isFinite(n) ? n : 0)));
}

export function submitAnswer(s: GameState, playerId: string, answer: Answer): GameState {
  if (s.phase !== "question" || s.answers[playerId]) return s;
  if (!s.participants.some((p) => p.id === playerId)) return s;
  // 協力モードでは、回答した時点のチームのヒント回数で採点する
  const a = { ...answer, hints: s.mode === "coop" ? s.teamHints : clampHints(answer.hints) };
  return { ...s, answers: { ...s.answers, [playerId]: a }, version: s.version + 1 };
}

/** 協力モードで、だれかがヒントを使ったときにチーム全員の写真を1段階縮小する */
export function addTeamHint(s: GameState, playerId: string): GameState {
  if (s.phase !== "question" || s.mode !== "coop" || s.teamHints >= MAX_HINTS) return s;
  if (!s.participants.some((p) => p.id === playerId)) return s;
  return { ...s, teamHints: s.teamHints + 1, version: s.version + 1 };
}

export function updateSelection(
  s: GameState,
  playerId: string,
  sel: { maker: string | null; model: string | null },
): GameState {
  if (s.phase !== "question" || s.answers[playerId]) return s;
  return { ...s, selections: { ...s.selections, [playerId]: sel }, version: s.version + 1 };
}

function reveal(s: GameState, now: number, activeIds: Set<string>): GameState {
  const q = s.questions[s.round];
  const results: Record<string, RoundResult> = {};
  const scores = { ...s.scores };
  for (const p of s.participants) {
    const r = scoreAnswer(q, s.answers[p.id], s.mode);
    results[p.id] = r;
    scores[p.id] = (scores[p.id] ?? 0) + r.points;
  }
  let coopBonus = s.coopBonus;
  if (s.mode === "coop") {
    const active = s.participants.filter((p) => activeIds.has(p.id));
    if (active.length > 0 && active.every((p) => results[p.id].makerOk && results[p.id].modelOk)) {
      coopBonus += COOP_ALL_CORRECT_BONUS;
    }
  }
  return {
    ...s,
    phase: "reveal",
    results,
    review: {
      ...s.review,
      [s.round]: Object.fromEntries(s.participants.map(({ id }) => [
        id, { ...results[id], maker: s.answers[id]?.maker ?? null, model: s.answers[id]?.model ?? null },
      ])),
    },
    scores,
    coopBonus,
    deadline: now + REVEAL_MS,
    version: s.version + 1,
  };
}

/** ホストが定期的に呼ぶ。時間切れや全員回答で次の段階へ進める */
export function tick(s: GameState, now: number, activeIds: Set<string>): GameState {
  if (s.phase === "question") {
    const active = s.participants.filter((p) => activeIds.has(p.id));
    const allAnswered = active.length > 0 && active.every((p) => s.answers[p.id]);
    if (allAnswered || now >= s.deadline) return reveal(s, now, activeIds);
  } else if (s.phase === "reveal" && now >= s.deadline) {
    const next = s.round + 1;
    if (next >= s.totalRounds) {
      return { ...s, phase: "finished", version: s.version + 1 };
    }
    return {
      ...s,
      phase: "question",
      round: next,
      answers: {},
      selections: {},
      results: {},
      teamHints: 0,
      deadline: now + QUESTION_MS,
      version: s.version + 1,
    };
  }
  return s;
}

export function backToLobby(s: GameState): GameState {
  return { ...initialState(), mode: s.mode, photoMode: s.photoMode, totalRounds: s.totalRounds, version: s.version + 1 };
}

export function correctCount(game: GameState, playerId: string): number | null {
  const rounds = Object.values(game.review ?? {});
  if (rounds.length !== game.totalRounds) return null;
  return rounds.filter((round) => round[playerId]?.makerOk && round[playerId]?.modelOk).length;
}

export function teamScore(s: GameState): number {
  return Object.values(s.scores).reduce((a, b) => a + b, 0) + s.coopBonus;
}

export function maxScorePerRound(mode: Mode): number {
  return MAKER_POINTS + MODEL_POINTS + (mode === "versus" ? SPEED_BONUS_MAX : 0);
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomRoomCode(length = 4): string {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}
