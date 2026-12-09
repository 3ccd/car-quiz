// Wikimedia Commons から車の写真を探して data/cars.json と public/cars.json を作る。
// 使い方: npm run cars:fetch
//
// scripts/car-list.json の各車種について、自由ライセンス(CC BY / CC BY-SA / CC0 / パブリックドメイン)の
// 横長の写真を検索して1枚選びます。選ばれた写真が不適切なときは、car-list.json の該当行に
//   "file": "File:写真のファイル名.jpg"
// を足して再実行すると、その写真に固定できます。候補は data/candidates.json に書き出します。
// "exclude" に正規表現を書くと、タイトルにそれを含む写真を除外します(例: 派生車種)。
// "match" を書くと、写真のタイトルに含まれていなければならない語を指定できます(省略時は query と同じ)。
// 語の末尾に * を付けると前方一致になります。
// 社内プロキシなどを通す場合は NODE_USE_ENV_PROXY=1 を付けて実行してください。

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://commons.wikimedia.org/w/api.php";
const USER_AGENT = "car-quiz-seed-script/0.1 (educational quiz game)";
const THUMB_WIDTH = 1280;

const BAD_WORDS =
  /interior|innenraum|engine|motorraum|dashboard|armaturenbrett|cockpit|logo|badge|emblem|wheel|felge|seat|trunk|kofferraum|detail|steering|lenkrad|light|leuchte|licht|rear|heck|back|concept|vision|prototyp|study|safety car|model car|modell|\btoys?\b|scale|lego|diecast|crash|wreck|accident|police|polizei|polizia|guardia|carabinieri|taxi|rally|race|racing|t16|drawing|brochure|advert|patent|stamp|museum/i;
const FRONT_WORDS = /front|frontansicht|vorne|3\/4|three.quarter/i;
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
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (res.ok) {
      const data = await res.json();
      // APIは混雑時にも200で error を返すことがある
      if (data.error) {
        if (/ratelimit|maxlag|toomany/i.test(data.error.code ?? "")) {
          await sleep(5000 * (attempt + 1));
          continue;
        }
        throw new Error(`API error ${data.error.code}: ${data.error.info}`);
      }
      return data;
    }
    if (res.status === 429 || res.status >= 500) {
      const retryAfter = Number(res.headers.get("retry-after")) || 0;
      await sleep(Math.max(retryAfter * 1000, 5000 * (attempt + 1)));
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

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** タイトルに車名の語がすべて、単語として含まれているか(例: "86" は "1986" に一致させない) */
function titleMatches(title, match) {
  const t = title.replace(/^File:/, "").replace(/[_]/g, " ");
  return match
    .split(/\s+/)
    .every((w) =>
      // 末尾が * の語は前方一致(例: "Hurac*" は Huracán にも Huracan にも一致)
      w.endsWith("*")
        ? new RegExp(`(^|[^a-z0-9])${escapeRe(w.slice(0, -1))}`, "i").test(t)
        : new RegExp(`(^|[^a-z0-9])${escapeRe(w)}([^a-z0-9]|$)`, "i").test(t),
    );
}

function score(c) {
  // 検索順位を基本に、前から撮った写真を優先する
  return (FRONT_WORDS.test(c.title) ? 15 : 0) - c.index;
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
    gsrlimit: "50",
    ...IMAGEINFO,
  });
  const pages = data.query?.pages ?? [];
  const candidates = pages
    .map(toCandidate)
    .filter(isUsable)
    .filter((c) => titleMatches(c.title, entry.match ?? entry.query))
    .filter((c) => !entry.exclude || !new RegExp(entry.exclude, "i").test(c.title))
    .sort((a, b) => score(b) - score(a));
  return { chosen: candidates[0] ?? null, candidates: candidates.slice(0, 5) };
}

async function main() {
  const list = JSON.parse(await readFile(join(root, "scripts/car-list.json"), "utf8"));
  // 例: node scripts/fetch-wikimedia.mjs "Toyota Prius" "Toyota Supra"(指定した車種だけ取り直す)
  //    node scripts/fetch-wikimedia.mjs --missing(data/cars.json にまだない車種だけ取得する)
  const args = process.argv.slice(2);
  let onlyList = args.filter((a) => !a.startsWith("--"));
  if (args.includes("--missing")) {
    const have = new Set(
      JSON.parse(await readFile(join(root, "data/cars.json"), "utf8").catch(() => "[]")).map((c) => c.id),
    );
    onlyList = list.filter((e) => !have.has(slug(e.query))).map((e) => e.query);
    console.log(`未取得の車種: ${onlyList.length}台`);
    if (onlyList.length === 0) return;
  }
  const only = onlyList.length > 0;
  const cars = [];
  const report = {};
  const missing = [];

  for (const entry of list) {
    if (only && !onlyList.includes(entry.query)) continue;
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
    await sleep(1200);
  }

  if (cars.length === 0) {
    console.error("\n1台も取得できなかったため、既存のデータは変更しません。ネットワーク接続を確認してください。");
    process.exit(1);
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
