// data/cars.json(Wikimedia)と data/custom-cars.json(自分の写真)を Supabase の cars テーブルに登録する。
// 使い方: .env.local に NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を書いてから npm run cars:seed

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

async function readJson(path) {
  try {
    return JSON.parse(await readFile(join(root, path), "utf8"));
  } catch {
    return [];
  }
}

const toRow = (source) => (c) => ({
  id: c.id,
  maker: c.maker,
  model: c.model,
  image_url: c.imageUrl,
  credit: c.credit ?? null,
  license: c.license ?? null,
  license_url: c.licenseUrl ?? null,
  source_url: c.sourceUrl ?? null,
  source,
});

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を .env.local に設定してください。");
    process.exit(1);
  }
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const rows = [
    ...(await readJson("data/cars.json")).map(toRow("wikimedia")),
    ...(await readJson("data/custom-cars.json")).map(toRow("user")),
  ];
  if (rows.length === 0) {
    console.error("登録するデータがありません。先に npm run cars:fetch を実行してください。");
    process.exit(1);
  }

  const { error } = await supabase.from("cars").upsert(rows, { onConflict: "id" });
  if (error) {
    console.error("登録に失敗しました:", error.message);
    process.exit(1);
  }
  console.log(`${rows.length}台分を登録しました。`);
}

main();
