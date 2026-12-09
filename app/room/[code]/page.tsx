"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { normalizeRoomCode } from "@/lib/game";
import { useName } from "@/lib/useName";
import { SOLO_CODE, useRoom } from "@/lib/useRoom";
import { Finished, Lobby, QuestionView } from "./views";

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const raw = decodeURIComponent(params.code ?? "");
  const code = raw.toLowerCase() === SOLO_CODE ? SOLO_CODE : normalizeRoomCode(raw);
  const { name, setName, loaded } = useName();
  const [confirmed, setConfirmed] = useState("");

  useEffect(() => {
    if (loaded && name.trim() && !confirmed) setConfirmed(name.trim());
    // 名前の確定は最初の1回だけ(入力のたびに再接続しないように)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  if (!loaded) return <p className="muted">読み込み中…</p>;

  if (!confirmed) {
    return (
      <>
        <h1>部屋に参加</h1>
        <form
          className="panel row"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) setConfirmed(name.trim());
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
            決定
          </button>
        </form>
      </>
    );
  }

  return <Room code={code} name={confirmed} />;
}

function Room({ code, name }: { code: string; name: string }) {
  const room = useRoom(code, name);
  const { status, game } = room;

  if (status === "no-supabase") {
    return (
      <Notice title="対戦・協力は使えません">
        Supabaseの環境変数が設定されていません。<Link href={`/room/${SOLO_CODE}`}>ひとりで遊ぶ</Link>
      </Notice>
    );
  }
  if (status === "full") {
    return <Notice title="満員です">この部屋はすでに3人が参加しています。別の部屋コードを使ってください。</Notice>;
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
