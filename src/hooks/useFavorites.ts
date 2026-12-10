import { useCallback, useState } from 'react';
import { TOOLS, type ToolId } from '../types/tools';

const VALID_IDS = new Set<string>(TOOLS.map((t) => t.id));
const DEFAULT_FAVORITES: Exclude<ToolId, 'overview'>[] = ['calculator', 'qr-code', 'notes', 'coder'];
const LOCAL_KEY = 'deskkit-pinned-tools';

function readLocalFavorites(): Exclude<ToolId, 'overview'>[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return DEFAULT_FAVORITES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is Exclude<ToolId, 'overview'> => VALID_IDS.has(id)).slice(0, 16);
    }
  } catch {
    // ignore
  }
  return DEFAULT_FAVORITES;
}

export function useFavorites() {
  const [favorites, setFavorites] = useState<Exclude<ToolId, 'overview'>[]>(readLocalFavorites);

  const toggleFavorite = useCallback(
    (id: Exclude<ToolId, 'overview'>) => {
      setFavorites((prev) => {
        const next = prev.includes(id)
          ? prev.filter((item) => item !== id)
          : [...prev, id].slice(0, 16);
        try {
          localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    []
  );

  return { favorites, toggleFavorite };
}
