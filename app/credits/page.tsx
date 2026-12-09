"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadCars } from "@/lib/cars";
import type { Car } from "@/lib/types";

export default function CreditsPage() {
  const [cars, setCars] = useState<Car[] | null>(null);

  useEffect(() => {
    loadCars().then(setCars, () => setCars([]));
  }, []);

  return (
    <>
      <Link href="/" className="small">
        ← トップへ
      </Link>
      <h1>写真のクレジット</h1>
      <p className="muted">
        このゲームの写真は、各撮影者がクリエイティブ・コモンズなどのライセンスで公開しているものです。
      </p>
      <section className="panel">
        {cars === null && <p className="muted">読み込み中…</p>}
        {cars?.length === 0 && <p className="muted">まだ車のデータがありません。</p>}
        <ul className="credit" style={{ paddingLeft: 18, fontSize: "0.85rem" }}>
          {[...(cars ?? [])]
            .sort((a, b) => a.maker.localeCompare(b.maker, "ja") || a.model.localeCompare(b.model, "ja"))
            .map((c) => (
              <li key={c.id}>
                {c.maker} {c.model}: {c.credit || "不明"}
                {c.license && ` / ${c.license}`}
                {c.sourceUrl && (
                  <>
                    {" / "}
                    <a href={c.sourceUrl} target="_blank" rel="noreferrer">
                      出典
                    </a>
                  </>
                )}
              </li>
            ))}
        </ul>
      </section>
    </>
  );
}
