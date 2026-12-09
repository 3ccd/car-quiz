// data/cars.json と data/custom-cars.json から supabase/seed.sql を作る。
// 秘密鍵を使わずに、Supabase の SQL Editor に貼り付けて車のデータを登録できます。
// 使い方: npm run cars:sql

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

async function readJson(path) {
  try {
    return JSON.parse(await readFile(join(root, path), "utf8"));
  } catch {
    return [];
  }
}

const q = (v) => (v == null ? "null" : `'${String(v).replace(/'/g, "''")}'`);

const rows = [
  ...(await readJson("data/cars.json")).map((c) => ({ ...c, source: "wikimedia" })),
  ...(await readJson("data/custom-cars.json")).map((c) => ({ ...c, source: "user" })),
];
if (rows.length === 0) {
  console.error("データがありません。先に npm run cars:fetch を実行してください。");
  process.exit(1);
}

const values = rows
  .map(
    (c) =>
      `  (${[c.id, c.maker, c.model, c.imageUrl, c.credit, c.license, c.licenseUrl, c.sourceUrl, c.source]
        .map(q)
        .join(", ")})`,
  )
  .join(",\n");

const sql = `-- npm run cars:sql で自動生成。schema.sql の実行後に SQL Editor で実行してください(何度実行しても安全です)。
insert into public.cars (id, maker, model, image_url, credit, license, license_url, source_url, source)
values
${values}
on conflict (id) do update set
  maker = excluded.maker,
  model = excluded.model,
  image_url = excluded.image_url,
  credit = excluded.credit,
  license = excluded.license,
  license_url = excluded.license_url,
  source_url = excluded.source_url,
  source = excluded.source;
`;

await writeFile(join(root, "supabase/seed.sql"), sql);
console.log(`${rows.length}台分を supabase/seed.sql に書き出しました。`);
