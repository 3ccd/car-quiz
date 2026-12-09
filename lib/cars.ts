import { getSupabase } from "./supabase";
import type { Car } from "./types";

type CarRow = {
  id: string;
  maker: string;
  model: string;
  image_url: string;
  credit: string | null;
  license: string | null;
  license_url: string | null;
  source_url: string | null;
};

/** Supabaseの cars テーブルから読み込む。使えないときは public/cars.json を使う */
export async function loadCars(): Promise<Car[]> {
  const supabase = getSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("cars")
      .select("id, maker, model, image_url, credit, license, license_url, source_url")
      .eq("enabled", true);
    if (!error && data && data.length > 0) {
      return (data as CarRow[]).map((r) => ({
        id: r.id,
        maker: r.maker,
        model: r.model,
        imageUrl: r.image_url,
        credit: r.credit,
        license: r.license,
        licenseUrl: r.license_url,
        sourceUrl: r.source_url,
      }));
    }
    if (error) console.warn("Supabaseから車のデータを読めませんでした:", error.message);
  }
  const res = await fetch("/cars.json", { cache: "no-store" });
  if (!res.ok) return [];
  return (await res.json()) as Car[];
}
