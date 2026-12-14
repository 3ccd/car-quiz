import type { Car } from "./types";

export async function loadCars(): Promise<Car[]> {
  const response = await fetch("/listings/deck.json", { cache: "no-store" });
  if (!response.ok) throw new Error("出品写真の準備ができていません");
  return response.json();
}
