import { MAX_PLAYERS, type Player } from "./types";

export function roomMembers(presences: Record<string, Player[]>): Player[] {
  const unique = new Map<string, Player>();
  for (const metas of Object.values(presences)) {
    for (const { id, name, joinedAt } of metas) {
      if (!id || typeof name !== "string" || !Number.isFinite(joinedAt)) continue;
      const previous = unique.get(id);
      if (!previous || joinedAt < previous.joinedAt) unique.set(id, { id, name, joinedAt });
    }
  }
  const members = [...unique.values()]
    .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id))
    .slice(0, MAX_PLAYERS);
  const nameKey = (name: string) => name.normalize("NFKC").toLowerCase();
  const reserved = new Set(members.map((p) => nameKey(p.name)));
  const used = new Set<string>();

  return members.map((player) => {
    let name = player.name;
    if (used.has(nameKey(name))) {
      let suffix = 2;
      do {
        name = `${player.name} (${suffix++})`;
      } while (reserved.has(nameKey(name)) || used.has(nameKey(name)));
    }
    used.add(nameKey(name));
    return { ...player, name };
  });
}
