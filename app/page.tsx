"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { normalizeRoomCode, randomRoomCode } from "@/lib/game";
import { isSupabaseConfigured } from "@/lib/supabase";
import { MAX_PLAYERS } from "@/lib/types";
import { SOLO_CODE } from "@/lib/useRoom";

export default function Home() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState("");
  const code = normalizeRoomCode(joinCode);

  return (
    <>
      <h1>🚗 車クイズ</h1>
      <p className="muted">写真の車のメーカーと車名を当てよう。部屋コードを共有すれば、最大{MAX_PLAYERS}人で対戦・協力できます。</p>

      <section className="panel">
        <h2>友達と遊ぶ</h2>
        {!isSupabaseConfigured && (
          <p className="error">
            Supabaseが未設定のため、友達との対戦・協力は使えません。ひとりで練習は遊べます。
          </p>
        )}
        <div className="row">
          <button
            className="primary"
            disabled={!isSupabaseConfigured}
            onClick={() => router.push(`/room/${randomRoomCode()}`)}
          >
            部屋を作る
          </button>
          <span className="muted small">作った部屋のコードを友達に伝えてください</span>
        </div>
        <form
          className="row"
          style={{ marginTop: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length >= 4) router.push(`/room/${code}`);
          }}
        >
          <input
            type="text"
            className="code-input"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="部屋コード"
            aria-label="部屋コード"
            maxLength={8}
            autoCapitalize="characters"
            autoComplete="off"
          />
          <button type="submit" disabled={code.length < 4 || !isSupabaseConfigured}>
            参加する
          </button>
        </form>
      </section>

      <section className="panel">
        <h2>ひとりで練習</h2>
        <button onClick={() => router.push(`/room/${SOLO_CODE}`)}>
          ひとりで遊ぶ
        </button>
      </section>

      <p className="muted small" style={{ marginTop: 24 }}>
        <a href="/credits">写真のクレジット</a>
      </p>
    </>
  );
}
