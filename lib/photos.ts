import type { Crop, PhotoPart } from "./types";

const frontParts: readonly Crop[] = [
  { part: "headlight", x: 0.31, y: 0.51 },
  { part: "mirror", x: 0.60, y: 0.39 },
  { part: "pillar", x: 0.66, y: 0.33 },
];

const partsByView: Record<string, readonly Crop[]> = {
  front: frontParts,
  rear: [{ part: "taillight", x: 0.33, y: 0.48 }],
  side: [{ part: "pillar", x: 0.53, y: 0.39 }, { part: "mirror", x: 0.34, y: 0.44 }],
  interior: [{ part: "interior", x: 0.59, y: 0.49 }],
};

const explicitParts: [RegExp, PhotoPart][] = [
  [/テールランプ|テールライト|リ[アヤ]コンビネーション/, "taillight"],
  [/サイドミラー|ドアミラー/, "mirror"],
  [/ピラー/, "pillar"],
  [/ヘッドライト|ヘッドランプ/, "headlight"],
];

function classify(caption: string): readonly Crop[] {
  const detail = explicitParts.find(([pattern]) => pattern.test(caption));
  if (detail) return [{ part: detail[1], x: 0.5, y: 0.5 }];
  if (/インパネ|インテリア|コックピット|室内|内装|ダッシュボード/.test(caption)) return partsByView.interior;
  if (/(?<!テ)リ[アヤ]|後面|バックスタイル/.test(caption)) return partsByView.rear;
  if (/側面|サイドビュー/.test(caption)) return partsByView.side;
  if (/フロント|前方|前面/.test(caption)) return frontParts;
  return [];
}

export function fallbackCrops(imageUrl: string): Crop[] {
  return frontParts.map((crop) => ({ ...crop, imageUrl }));
}

// The catalog carousel exposes a JSON data-photo attribute on each image.
export function parseCatalogCrops(html: string, imageUrl: string): Crop[] {
  const crops = new Map<PhotoPart, Crop>();
  for (const [, attribute] of html.matchAll(/\bdata-photo="([^"]*)"/g)) {
    let image: { pic?: string; caption?: string };
    try {
      image = JSON.parse(attribute.replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
    } catch {
      continue;
    }
    if (!image || typeof image.pic !== "string" || typeof image.caption !== "string") continue;
    const url = image.pic.startsWith("//") ? `https:${image.pic}` : image.pic;
    if (!/^https:\/\/ccsrpcma\.carsensor\.net\/CSphoto\/cat\/[\w/]+\.jpg$/i.test(url)) continue;
    for (const crop of classify(image.caption)) {
      if (!crops.has(crop.part)) crops.set(crop.part, { ...crop, imageUrl: url });
    }
  }
  for (const crop of fallbackCrops(imageUrl)) {
    if (!crops.has(crop.part)) crops.set(crop.part, crop);
  }
  return [...crops.values()];
}
