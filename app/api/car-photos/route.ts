import cars from "@/public/cars.json";
import { fallbackCrops, parseCatalogCrops } from "@/lib/photos";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const car = cars.find((row) => row.id === id);
  if (!car) return Response.json({ error: "Unknown car" }, { status: 404 });

  try {
    const response = await fetch(car.sourceUrl, {
      next: { revalidate: 86_400 },
      signal: AbortSignal.timeout(3_500),
    });
    if (response.ok) return Response.json(parseCatalogCrops(await response.text(), car.imageUrl));
  } catch {
    // The catalog thumbnails still work if a detail page is temporarily unavailable.
  }
  return Response.json(fallbackCrops(car.imageUrl));
}
