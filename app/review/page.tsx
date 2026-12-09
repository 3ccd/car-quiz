"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadCars } from "@/lib/cars";
import type { Car } from "@/lib/types";

/** 出題される写真と正解を一覧で確認するページ(写真が不適切な車種を見つけるため) */
export default function ReviewPage() {
  const [cars, setCars] = useState<Car[] | null>(null);

  useEffect(() => {
    loadCars().then(setCars, () => setCars([]));
  }, []);

  return (
    <>
      <Link href="/" className="small">
        ← トップへ
      </Link>
      <h1>写真の確認</h1>
      <p className="muted small">
        {cars ? `${cars.length}台` : "読み込み中…"}。不適切な写真は scripts/car-list.json に &quot;file&quot; または
        &quot;exclude&quot; を書いて取り直してください(README参照)。
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12, marginTop: 16 }}>
        {(cars ?? []).map((c) => (
          <figure key={c.id} style={{ margin: 0 }} className="panel">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.imageUrl} alt={`${c.maker} ${c.model}`} loading="lazy" style={{ width: "100%", borderRadius: 8 }} />
            <figcaption>
              <strong>
                {c.maker} {c.model}
              </strong>
              <div className="credit">
                id: {c.id}
                {c.sourceUrl && (
                  <>
                    {" / "}
                    <a href={c.sourceUrl} target="_blank" rel="noreferrer">
                      出典
                    </a>
                  </>
                )}
              </div>
            </figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}
