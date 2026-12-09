"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { loadCars } from "./cars";
import { addTeamHint, backToLobby, initialState, startGame, submitAnswer, tick, updateSelection } from "./game";
import { getSupabase } from "./supabase";
import { MAX_PLAYERS, QUESTION_MS, type Answer, type GameState, type Mode, type Player } from "./types";

export type RoomStatus = "connecting" | "ready" | "full" | "error" | "no-supabase";

export const SOLO_CODE = "solo";

type StatePayload = { state: Omit<GameState, "deadline">; remainingMs: number };
type AnswerPayload = { playerId: string; answer: Answer };
type HintPayload = { playerId: string };
type SelectPayload = { playerId: string; maker: string | null; model: string | null };

function getPlayerId(): string {
  // タブごとに別のプレイヤーとして扱う(同じPCの2つのタブでも動作確認できるように)
  const key = "car-quiz:player-id";
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
  }
  return id;
}

function playersFromPresence(channel: RealtimeChannel): Player[] {
  const raw = channel.presenceState<{ id: string; name: string; joinedAt: number }>();
  const list: Player[] = [];
  for (const metas of Object.values(raw)) {
    const m = metas[0];
    if (m?.id) list.push({ id: m.id, name: m.name, joinedAt: m.joinedAt });
  }
  return list.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
}

export function useRoom(code: string, name: string) {
  const isSolo = code === SOLO_CODE;
  const me = useMemo<Player | null>(
    () => (name ? { id: getPlayerId(), name, joinedAt: Date.now() } : null),
    [name],
  );

  const [status, setStatus] = useState<RoomStatus>("connecting");
  const [players, setPlayers] = useState<Player[]>([]);
  const [game, setGame] = useState<GameState>(initialState);
  const [error, setError] = useState<string | null>(null);

  const gameRef = useRef<GameState>(game);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const playersRef = useRef<Player[]>([]);
  const isHost = !!me && players[0]?.id === me.id;
  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;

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
    if (!me) return;
    if (isSolo) {
      playersRef.current = [me];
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
        const all = playersFromPresence(channel);
        const members = all.slice(0, MAX_PLAYERS);
        if (all.some((p) => p.id === me.id) && !members.some((p) => p.id === me.id)) {
          left = true;
          setStatus("full");
          void channel.untrack();
          void supabase.removeChannel(channel);
          channelRef.current = null;
          return;
        }
        playersRef.current = members;
        setPlayers(members);
        // ホストは新しく来た人にも現在の状態を送る(ホストが抜けたときは次に古い参加者が引き継ぐ)
        if (members[0]?.id === me.id) {
          isHostRef.current = true;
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
        commit(submitAnswer(gameRef.current, p.playerId, p.answer));
      })
      .on("broadcast", { event: "hint" }, ({ payload }) => {
        if (!isHostRef.current) return;
        commit(addTeamHint(gameRef.current, (payload as HintPayload).playerId));
      })
      .on("broadcast", { event: "select" }, ({ payload }) => {
        if (!isHostRef.current) return;
        const p = payload as SelectPayload;
        commit(updateSelection(gameRef.current, p.playerId, { maker: p.maker, model: p.model }));
      })
      .subscribe(async (s) => {
        if (s === "SUBSCRIBED") {
          await channel.track({ id: me.id, name: me.name, joinedAt: me.joinedAt });
          void channel.send({ type: "broadcast", event: "hello", payload: {} });
          setStatus((prev) => (prev === "full" ? prev : "ready"));
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
          setStatus("error");
          setError("リアルタイム接続に失敗しました。ページを再読み込みしてください。");
        }
      });

    return () => {
      left = true;
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [code, isSolo, me, broadcastState, commit]);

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
    async (mode: Mode, rounds: number) => {
      if (!isHostRef.current) return;
      setError(null);
      try {
        const cars = await loadCars();
        if (cars.length < 4) {
          setError("車のデータが4台以上必要です。データ登録スクリプトを実行してください。");
          return;
        }
        commit(
          startGame(gameRef.current, {
            mode,
            rounds: Math.min(rounds, cars.length),
            cars,
            players: playersRef.current,
            now: Date.now(),
          }),
        );
      } catch (e) {
        setError(`車のデータを読み込めませんでした: ${(e as Error).message}`);
      }
    },
    [commit],
  );

  const answer = useCallback(
    (maker: string | null, model: string | null, hints: number) => {
      if (!me) return;
      const g = gameRef.current;
      const elapsedMs = Math.min(QUESTION_MS, Math.max(0, QUESTION_MS - (g.deadline - Date.now())));
      const a: Answer = { maker, model, elapsedMs, hints };
      if (isHostRef.current) commit(submitAnswer(g, me.id, a));
      else
        void channelRef.current?.send({
          type: "broadcast",
          event: "answer",
          payload: { playerId: me.id, answer: a } satisfies AnswerPayload,
        });
    },
    [me, commit],
  );

  const select = useCallback(
    (maker: string | null, model: string | null) => {
      if (!me || gameRef.current.mode !== "coop") return;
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
        payload: { playerId: me.id } satisfies HintPayload,
      });
  }, [me, commit]);

  const toLobby = useCallback(() => {
    if (isHostRef.current) commit(backToLobby(gameRef.current));
  }, [commit]);

  return { status, error, me, players, isHost, game, start, answer, select, teamHint, toLobby };
}
