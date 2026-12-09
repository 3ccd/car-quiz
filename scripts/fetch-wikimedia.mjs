// Wikimedia Commons から車の写真を探して data/cars.json と public/cars.json を作る。
// 使い方: npm run cars:fetch
//
// scripts/car-list.json の各車種について、自由ライセンス(CC BY / CC BY-SA / CC0 / パブリックドメイン)の
// 横長の写真を検索して1枚選びます。選ばれた写真が不適切なときは、car-list.json の該当行に
//   "file": "File:写真のファイル名.jpg"
// を足して再実行すると、その写真に固定できます。候補は data/candidates.json に書き出します。

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://commons.wikimedia.org/w/api.php";
const USER_AGENT = "car-quiz-seed-script/0.1 (educational quiz game)";
const THUMB_WIDTH = 1280;

const BAD_WORDS =
  /interior|engine|dashboard|cockpit|logo|badge|emblem|wheel|rim|seat|trunk|boot|motor|detail|steering|tail ?light|headlight|key|model car|toy|scale|lego|diecast|crash|wreck|police|taxi|rally|race|racing|drawing|brochure|advert|patent/i;
const LICENSE_OK = /^(cc[ -]by(-sa)?( \d(\.\d)?)?|cc0|public domain|pd)/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stripHtml(s) {
  return (s ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
}

function slug(s) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function api(params) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params })}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) {
      await sleep(2000 * (attempt + 1));
      continue;
    }
    throw new Error(`HTTP ${res.status} ${url}`);
  }
  throw new Error(`再試行しても失敗しました: ${url}`);
}

const IMAGEINFO = {
  prop: "imageinfo",
  iiprop: "url|size|mime|extmetadata",
  iiurlwidth: String(THUMB_WIDTH),
  iiextmetadatafilter: "Artist|Credit|LicenseShortName|LicenseUrl",
};

function toCandidate(page) {
  const info = page.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata ?? {};
  return {
    title: page.title,
    index: page.index ?? 0,
    mime: info.mime,
    width: info.width,
    height: info.height,
    imageUrl: info.thumburl ?? info.url,
    sourceUrl: info.descriptionurl,
    credit: stripHtml(meta.Artist?.value) || stripHtml(meta.Credit?.value) || null,
    license: stripHtml(meta.LicenseShortName?.value) || null,
    licenseUrl: meta.LicenseUrl?.value ?? null,
  };
}

function isUsable(c) {
  if (!c) return false;
  if (!LICENSE_OK.test(c.license ?? "")) return false;
  if (c.mime !== "image/jpeg") return false;
  if (c.width < 1200) return false;
  const ratio = c.width / c.height;
  if (ratio < 1.2 || ratio > 2.2) return false;
  return !BAD_WORDS.test(c.title);
}

function score(c, query) {
  const tokens = query.toLowerCase().split(/\s+/);
  const title = c.title.toLowerCase();
  const hits = tokens.filter((t) => title.includes(t)).length;
  // 検索順位を基本に、タイトルに車名がそろっていれば加点
  return hits * 10 - c.index;
}

async function findImage(entry) {
  if (entry.file) {
    const data = await api({ action: "query", titles: entry.file, ...IMAGEINFO });
    const c = toCandidate(data.query?.pages?.[0] ?? {});
    return { chosen: c, candidates: c ? [c] : [] };
  }
  const data = await api({
    action: "query",
    generator: "search",
    gsrsearch: `${entry.query} filetype:bitmap`,
    gsrnamespace: "6",
    gsrlimit: "30",
    ...IMAGEINFO,
  });
  const pages = data.query?.pages ?? [];
  const candidates = pages
    .map(toCandidate)
    .filter(isUsable)
    .sort((a, b) => score(b, entry.query) - score(a, entry.query));
  return { chosen: candidates[0] ?? null, candidates: candidates.slice(0, 5) };
}

async function main() {
  const list = JSON.parse(await readFile(join(root, "scripts/car-list.json"), "utf8"));
  const only = process.argv[2]; // 例: node scripts/fetch-wikimedia.mjs "Toyota Prius"
  const cars = [];
  const report = {};
  const missing = [];

  for (const entry of list) {
    if (only && entry.query !== only) continue;
    try {
      const { chosen, candidates } = await findImage(entry);
      report[entry.query] = candidates.map((c) => ({ title: c.title, url: c.sourceUrl, license: c.license }));
      if (!chosen) {
        missing.push(entry.query);
        console.warn(`✗ ${entry.maker} ${entry.model}: 使える写真が見つかりませんでした`);
      } else {
        cars.push({
          id: slug(entry.query),
          maker: entry.maker,
          model: entry.model,
          imageUrl: chosen.imageUrl,
          credit: chosen.credit,
          license: chosen.license,
          licenseUrl: chosen.licenseUrl,
          sourceUrl: chosen.sourceUrl,
        });
        console.log(`✓ ${entry.maker} ${entry.model}: ${chosen.title} (${chosen.license})`);
      }
    } catch (e) {
      missing.push(entry.query);
      console.warn(`✗ ${entry.maker} ${entry.model}: ${e.message}`);
    }
    await sleep(300);
  }

  await mkdir(join(root, "data"), { recursive: true });
  if (only) {
    // 1車種だけ取り直したときは、既存のデータの該当行だけを置き換える
    const existing = JSON.parse(await readFile(join(root, "data/cars.json"), "utf8").catch(() => "[]"));
    const ids = new Set(cars.map((c) => c.id));
    cars.unshift(...existing.filter((c) => !ids.has(c.id)));
  }
  const json = `${JSON.stringify(cars, null, 2)}\n`;
  await writeFile(join(root, "data/cars.json"), json);
  await writeFile(join(root, "public/cars.json"), json);
  if (!only) await writeFile(join(root, "data/candidates.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`\n${cars.length}台分を data/cars.json と public/cars.json に保存しました。`);
  if (missing.length) console.log(`見つからなかった車種: ${missing.join(", ")}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
