"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { loadCars } from "./cars";
import { acceptingAnswers, addTeamHint, backToLobby, initialState, makeQuestions, startGame, submitAnswer, tick, updateSelection } from "./game";
import { roomMembers } from "./players";
import { getSupabase } from "./supabase";
import { QUESTION_MS, REACTIONS, isReply, type Answer, type GameState, type Mode, type PhotoMode, type Player, type Reaction } from "./types";

export type RoomStatus = "connecting" | "ready" | "full" | "error" | "no-supabase";

export const SOLO_CODE = "solo";

type StatePayload = { state: Omit<GameState, "deadline">; remainingMs: number };
type AnswerPayload = { round: number; playerId: string; answer: Answer };
type HintPayload = { round: number; playerId: string };
type SelectPayload = { playerId: string; maker: string | null; model: string | null };
type ReactionPayload = { playerId: string; emoji: Reaction; resultVersion?: number };
type VisibleReaction = ReactionPayload & { name: string; stamp: number };

export function useRoom(code: string, me: Player) {
  const isSolo = code === SOLO_CODE;

  const [status, setStatus] = useState<RoomStatus>("connecting");
  const [players, setPlayers] = useState<Player[]>([]);
  const [game, setGame] = useState<GameState>(initialState);
  const [error, setError] = useState<string | null>(null);
  const [reactions, setReactions] = useState<Record<string, VisibleReaction>>({});

  const gameRef = useRef<GameState>(game);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const playersRef = useRef<Player[]>([]);
  const startingRef = useRef(false);
  const blockAnswerUntil = useRef(0);
  const reactionTimers = useRef(new Map<string, { receivedAt: number; timer: ReturnType<typeof setTimeout> }>());
  const isHost = players[0]?.id === me.id;
  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;

  const displayReaction = useCallback((payload: ReactionPayload | undefined) => {
    if (!payload) return false;
    const reply = isReply(payload.emoji);
    if (reply) {
      if (gameRef.current.phase !== "finished" || payload.resultVersion !== gameRef.current.version) return false;
    } else if (!REACTIONS.some(value => value === payload.emoji)) return false;
    const player = playersRef.current.find((member) => member.id === payload.playerId);
    if (!player) return false;
    const now = Date.now();
    const key = reply ? "reply:" + player.id : player.id;
    const active = reactionTimers.current.get(key);
    if (active && now - active.receivedAt < 180) return false;
    if (active) clearTimeout(active.timer);
    setReactions((current) => ({ ...current, [key]: { ...payload, stamp: now, name: player.name } }));
    const timer = setTimeout(() => {
      reactionTimers.current.delete(key);
      setReactions(({ [key]: expired, ...remaining }) => remaining);
    }, reply ? 8_000 : 3_000);
    reactionTimers.current.set(key, { receivedAt: now, timer });
    return true;
  }, []);

  const react = useCallback((emoji: Reaction) => {
    const channel = channelRef.current;
    blockAnswerUntil.current = Date.now() + 350;
    const payload: ReactionPayload = { playerId: me.id, emoji };
    if (isReply(emoji)) payload.resultVersion = gameRef.current.version;
    if (channel && displayReaction(payload)) {
      void channel.send({ type: "broadcast", event: "reaction", payload });
    }
  }, [displayReaction, me.id]);

  const broadcastState = useCallback((s: GameState) => {
    const ch = channelRef.current;
    if (!ch) return;
    const { deadline, ...rest } = s;
    const payload: StatePayload = { state: rest, remainingMs: Math.max(0, deadline - Date.now()) };
    void ch.send({ type: "broadcast", event: "state", payload });
  }, []);

  /** ホストだけが呼ぶ。状態を更新して全員に配る */
  const commit = useCallback(
    (next: GameState) => {
      if (next === gameRef.current) return;
      gameRef.current = next;
      setGame(next);
      broadcastState(next);
    },
    [broadcastState],
  );

  // 接続とプレゼンス(参加者一覧)
  useEffect(() => {
    if (isSolo) {
      playersRef.current = [me];
      isHostRef.current = true;
      setPlayers([me]);
      setStatus("ready");
      return;
    }
    const supabase = getSupabase();
    if (!supabase) {
      setStatus("no-supabase");
      return;
    }

    const channel = supabase.channel(`car-quiz:${code}`, {
      config: { broadcast: { self: false }, presence: { key: me.id } },
    });
    channelRef.current = channel;
    let left = false;

    channel
      .on("presence", { event: "sync" }, () => {
        if (left) return;
        const presence = channel.presenceState<Player>();
        const members = roomMembers(presence);
        const tracked = Object.values(presence).some((metas) => metas.some((p) => p.id === me.id));
        if (tracked && !members.some((p) => p.id === me.id)) {
          left = true;
          isHostRef.current = false;
          setStatus("full");
          void supabase.removeChannel(channel);
          channelRef.current = null;
          return;
        }
        playersRef.current = members;
        isHostRef.current = members[0]?.id === me.id;
        setPlayers(members);
        if (tracked) setStatus("ready");
        // ホストは新しく来た人にも現在の状態を送る(ホストが抜けたときは次に古い参加者が引き継ぐ)
        if (isHostRef.current) {
          broadcastState(gameRef.current);
        }
      })
      .on("broadcast", { event: "state" }, ({ payload }) => {
        const p = payload as StatePayload;
        if (isHostRef.current) return;
        if (p.state.version < gameRef.current.version) return;
        const next: GameState = { ...p.state, deadline: Date.now() + p.remainingMs };
        gameRef.current = next;
        setGame(next);
      })
      .on("broadcast", { event: "hello" }, () => {
        if (isHostRef.current) broadcastState(gameRef.current);
      })
      .on("broadcast", { event: "answer" }, ({ payload }) => {
        if (!isHostRef.current) return;
        const p = payload as AnswerPayload;
        if (!acceptingAnswers(gameRef.current) || p.round !== gameRef.current.round) return;
        commit(submitAnswer(gameRef.current, p.playerId, p.answer));
      })
      .on("broadcast", { event: "hint" }, ({ payload }) => {
        if (!isHostRef.current) return;
        const hint = payload as HintPayload;
        if (acceptingAnswers(gameRef.current) && hint.round === gameRef.current.round) commit(addTeamHint(gameRef.current, hint.playerId));
      })
      .on("broadcast", { event: "select" }, ({ payload }) => {
        if (!isHostRef.current) return;
        const p = payload as SelectPayload;
        commit(updateSelection(gameRef.current, p.playerId, { maker: p.maker, model: p.model }));
      })
      .on("broadcast", { event: "reaction" }, ({ payload }) => {
        if (!left) displayReaction(payload as ReactionPayload | undefined);
      })
      .subscribe(async (s) => {
        if (left) return;
        if (s === "SUBSCRIBED") {
          const tracked = await channel.track(me).catch(() => "error");
          if (left) return;
          if (tracked !== "ok") {
            setError("参加情報を登録できませんでした。ページを再読み込みしてください。");
            setStatus("error");
            return;
          }
          void channel.send({ type: "broadcast", event: "hello", payload: {} });
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
          setStatus("error");
          setError("リアルタイム接続に失敗しました。ページを再読み込みしてください。");
        }
      });

    const timers = reactionTimers.current;
    return () => {
      left = true;
      isHostRef.current = false;
      channelRef.current = null;
      for (const { timer } of timers.values()) clearTimeout(timer);
      timers.clear();
      void supabase.removeChannel(channel);
    };
  }, [code, isSolo, me, broadcastState, commit, displayReaction]);

  // ホストは時間切れ・全員回答を監視して進行させる
  useEffect(() => {
    if (!isHost) return;
    const timer = setInterval(() => {
      const active = new Set(playersRef.current.map((p) => p.id));
      commit(tick(gameRef.current, Date.now(), active));
    }, 250);
    return () => clearInterval(timer);
  }, [isHost, commit]);

  const start = useCallback(
    async (mode: Mode, rounds: number, photoMode: PhotoMode = "zoom", mono = false) => {
      if (!isHostRef.current || startingRef.current) return;
      startingRef.current = true;
      setError(null);
      try {
        const cars = await loadCars();
        if (cars.length < 4) {
          setError("車のデータが4台以上必要です。データ登録スクリプトを実行してください。");
          return;
        }
        const deck = makeQuestions(cars, rounds);
        if (!deck.length) {
          setError("似た車種で4択を作れる問題がありません。");
          return;
        }
        const questions = deck;
        if (!isHostRef.current) return;
        commit(
          startGame(gameRef.current, {
            mode,
            photoMode, mono,
            questions,
            players: playersRef.current,
            now: Date.now(),
          }),
        );
      } catch (e) {
        setError(`車のデータを読み込めませんでした: ${(e as Error).message}`);
      } finally {
        startingRef.current = false;
      }
    },
    [commit],
  );

  const answer = useCallback(
    (maker: string | null, model: string | null, hints: number) => {
      if (!me) return;
      const g = gameRef.current;
      if (!acceptingAnswers(g) || Date.now() < blockAnswerUntil.current) return;
      const elapsedMs = Math.min(QUESTION_MS, Math.max(0, QUESTION_MS - (g.deadline - Date.now())));
      const a: Answer = { maker, model, elapsedMs, hints };
      if (isHostRef.current) commit(submitAnswer(g, me.id, a));
      else
        void channelRef.current?.send({
          type: "broadcast",
          event: "answer",
          payload: { playerId: me.id, round: g.round, answer: a } satisfies AnswerPayload,
        });
    },
    [me, commit],
  );

  const select = useCallback(
    (maker: string | null, model: string | null) => {
      if (!me || !acceptingAnswers(gameRef.current) || gameRef.current.mode !== "coop") return;
      if (isHostRef.current) commit(updateSelection(gameRef.current, me.id, { maker, model }));
      else
        void channelRef.current?.send({
          type: "broadcast",
          event: "select",
          payload: { playerId: me.id, maker, model } satisfies SelectPayload,
        });
    },
    [me, commit],
  );

  /** 協力モードのヒント。チーム全員の写真が縮小される */
  const teamHint = useCallback(() => {
    if (!me || gameRef.current.mode !== "coop") return;
    if (isHostRef.current) commit(addTeamHint(gameRef.current, me.id));
    else
      void channelRef.current?.send({
        type: "broadcast",
        event: "hint",
        payload: { playerId: me.id, round: gameRef.current.round } satisfies HintPayload,
      });
  }, [me, commit]);

  const toLobby = useCallback(() => {
    if (isHostRef.current) commit(backToLobby(gameRef.current));
  }, [commit]);

  return { status, error, me, players, isHost, isSolo, game, start, answer, select, teamHint, toLobby, react, reactions };
}
