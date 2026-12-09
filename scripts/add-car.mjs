// 自分で用意した写真を Supabase Storage にアップロードして、出題に追加する。
// 使い方:
//   npm run cars:add -- --maker トヨタ --model プリウス --file ./photos/prius.jpg --credit "撮影: 自分"
// 記録として data/custom-cars.json にも追記します(npm run cars:seed で再登録できるように)。

import { readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const BUCKET = "car-images";
const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

async function main() {
  const { values } = parseArgs({
    options: {
      maker: { type: "string" },
      model: { type: "string" },
      file: { type: "string" },
      credit: { type: "string", default: "撮影: 運営者" },
      license: { type: "string", default: "運営者が権利を所有" },
      id: { type: "string" },
    },
  });
  if (!values.maker || !values.model || !values.file) {
    console.error('必要な引数: --maker <メーカー> --model <車名> --file <画像ファイル> [--credit "撮影者"]');
    process.exit(1);
  }
  const ext = extname(values.file).toLowerCase();
  if (!MIME[ext]) {
    console.error("画像は .jpg / .png / .webp にしてください。");
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を .env.local に設定してください。");
    process.exit(1);
  }
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const id = values.id ?? `user-${Date.now().toString(36)}`;
  const path = `${id}${ext}`;
  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, await readFile(values.file), { contentType: MIME[ext], upsert: true });
  if (upErr) throw new Error(`アップロードに失敗しました: ${upErr.message}`);
  const imageUrl = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

  const car = {
    id,
    maker: values.maker,
    model: values.model,
    imageUrl,
    credit: values.credit,
    license: values.license,
    licenseUrl: null,
    sourceUrl: null,
  };
  const { error } = await supabase.from("cars").upsert(
    {
      id: car.id,
      maker: car.maker,
      model: car.model,
      image_url: car.imageUrl,
      credit: car.credit,
      license: car.license,
      source: "user",
    },
    { onConflict: "id" },
  );
  if (error) throw new Error(`登録に失敗しました: ${error.message}`);

  const recordPath = join(root, "data/custom-cars.json");
  const list = JSON.parse(await readFile(recordPath, "utf8").catch(() => "[]")).filter((c) => c.id !== id);
  list.push(car);
  await writeFile(recordPath, `${JSON.stringify(list, null, 2)}\n`);
  console.log(`追加しました: ${car.maker} ${car.model} (${imageUrl})`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
