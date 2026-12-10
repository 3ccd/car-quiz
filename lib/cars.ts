import type { Car, Crop, Question } from "./types";

export async function loadCars(): Promise<Car[]> {
  const response = await fetch("/cars.json");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as Car[];
}

export async function chooseCatalogCrop(question: Question): Promise<Question> {
  try {
    const response = await fetch(`/api/car-photos?id=${encodeURIComponent(question.car.id)}`, {
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return question;
    const crops = (await response.json()) as Crop[];
    const crop = crops[Math.floor(Math.random() * crops.length)];
    return crop ? { ...question, crop, focusX: crop.x, focusY: crop.y } : question;
  } catch {
    return question;
  }
}
