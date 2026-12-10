"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { normalizeRoomCode } from "@/lib/game";
import { useName } from "@/lib/useName";
import { SOLO_CODE, useRoom } from "@/lib/useRoom";
import type { Player } from "@/lib/types";
import { Finished, Lobby, QuestionView } from "./views";

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const raw = params.code ?? "";
  const code = raw.toLowerCase() === SOLO_CODE ? SOLO_CODE : normalizeRoomCode(raw);
  if (code !== SOLO_CODE && code.length < 4) {
    return <Notice title="部屋コードを確認してください">4〜8文字の部屋コードが必要です。</Notice>;
  }
  return <RoomEntry key={code} code={code} />;
}

function RoomEntry({ code }: { code: string }) {
  const { name, setName, rememberName, loaded } = useName();
  const [player, setPlayer] = useState<Player | null>(null);

  if (!loaded) return <p className="muted">読み込み中…</p>;

  if (!player) {
    return (
      <>
        <h1>{code === SOLO_CODE ? "ひとりで練習" : `部屋 ${code} に参加`}</h1>
        <form
          className="panel row"
          onSubmit={(e) => {
            e.preventDefault();
            const nickname = name.trim();
            if (!nickname) return;
            rememberName(nickname);
            setPlayer({ id: crypto.randomUUID(), name: nickname, joinedAt: Date.now() });
          }}
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="ニックネーム"
            aria-label="あなたの名前"
            maxLength={12}
            autoFocus
          />
          <button className="primary" type="submit" disabled={!name.trim()}>
            {code === SOLO_CODE ? "練習する" : "この名前で参加"}
          </button>
        </form>
      </>
    );
  }

  return <Room code={code} player={player} retry={() => setPlayer(null)} />;
}

function Room({ code, player, retry }: { code: string; player: Player; retry: () => void }) {
  const room = useRoom(code, player);
  const { status, game } = room;

  if (status === "no-supabase") {
    return (
      <Notice title="対戦・協力は使えません">
        Supabaseの環境変数が設定されていません。<Link href={`/room/${SOLO_CODE}`}>ひとりで遊ぶ</Link>
      </Notice>
    );
  }
  if (status === "full") {
    return (
      <Notice title="満室です">
        3人が参加しています。空きが出たら再試行してください。{" "}
        <button onClick={retry}>参加画面へ戻る</button>
      </Notice>
    );
  }
  if (status === "error") {
    return <Notice title="接続エラー">{room.error}</Notice>;
  }
  if (status === "connecting") return <p className="muted">部屋に接続しています…</p>;

  return (
    <>
      <div className="spread">
        <Link href="/" className="small">
          ← トップへ
        </Link>
        {code !== SOLO_CODE && <span className="muted small">部屋コード {code}</span>}
      </div>
      {game.phase === "lobby" && <Lobby room={room} code={code} />}
      {(game.phase === "question" || game.phase === "reveal") && <QuestionView key={game.round} room={room} />}
      {game.phase === "finished" && <Finished room={room} />}
      {room.error && <p className="error">{room.error}</p>}
    </>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <h1>{title}</h1>
      <div className="panel">
        <p>{children}</p>
        <Link href="/">トップへ戻る</Link>
      </div>
    </>
  );
}
