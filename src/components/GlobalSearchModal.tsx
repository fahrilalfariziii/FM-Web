import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { overallFromCa } from '../utils/format';
import { ALL_NAV_ITEMS } from '../navigation/navConfig';
import { ClubBadge } from './ClubBadge';

export function GlobalSearchModal() {
  const { career, globalSearchOpen, setGlobalSearchOpen, setSelectedPlayerId, navigateTo } = useGameStore();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (globalSearchOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
    }
  }, [globalSearchOpen]);

  const results = useMemo(() => {
    if (!career) return { pages: [], players: [], clubs: [], leagues: [], staff: [] };
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        pages: ALL_NAV_ITEMS.filter((i) => ['home.command', 'squad.tactics', 'match.center', 'transfer.market', 'club.finance'].includes(i.id)),
        players: career.players.slice(0, 5),
        clubs: career.clubs.slice(0, 4),
        leagues: career.leagues.slice(0, 3),
        staff: career.staff.slice(0, 3),
      };
    }
    return {
      pages: ALL_NAV_ITEMS.filter((i) => i.labelId.toLowerCase().includes(q) || i.labelEn.toLowerCase().includes(q) || i.descriptionId.toLowerCase().includes(q)).slice(0, 6),
      players: career.players.filter((p) => p.name.toLowerCase().includes(q) || p.primaryPosition.toLowerCase() === q).slice(0, 8),
      clubs: career.clubs.filter((c) => c.name.toLowerCase().includes(q) || c.city.toLowerCase().includes(q)).slice(0, 6),
      leagues: career.leagues.filter((l) => l.name.toLowerCase().includes(q) || l.country.toLowerCase().includes(q)).slice(0, 4),
      staff: career.staff.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 4),
    };
  }, [career, query]);

  if (!globalSearchOpen || !career) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-start justify-center pt-[10vh] px-4" role="dialog" aria-modal="true" aria-label="Pencarian global">
      <div className="w-full max-w-2xl bg-white dark:bg-[var(--pc-surface)] border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-2xl">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari pemain, klub, staf, atau liga..."
            className="flex-1 bg-transparent text-sm outline-none"
          />
          <button
            type="button"
            onClick={() => setGlobalSearchOpen(false)}
            aria-label="Tutup pencarian"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 text-sm">
          {results.pages.length > 0 && (
            <div className="p-3">
              <div className="px-2 pb-1.5 text-xs font-medium text-slate-500">Halaman & Fitur</div>
              {results.pages.map((pg) => (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => {
                    navigateTo(pg.id);
                    setGlobalSearchOpen(false);
                  }}
                  className="w-full px-2 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/60 flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="font-medium">{pg.labelId}</span>
                  <span className="text-xs text-slate-500 truncate ml-2">{pg.descriptionId}</span>
                </button>
              ))}
            </div>
          )}
          {results.players.length > 0 && (
            <div className="p-3">
              <div className="px-2 pb-1.5 text-xs font-medium text-slate-500">Pemain</div>
              {results.players.map((p) => {
                const club = career.clubs.find((c) => c.id === p.clubId);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlayerId(p.id);
                      setGlobalSearchOpen(false);
                    }}
                    className="w-full px-2 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/60 flex items-center justify-between text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ClubBadge career={career} clubId={club?.id} size={18} hideName />
                      <div className="min-w-0 truncate">
                        <span className="font-medium">{p.name}</span>
                        <span className="text-xs text-slate-500 ml-2">{p.primaryPosition} · {p.age} th · {club?.name ?? 'Bebas Transfer'}</span>
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      OVR {overallFromCa(p.currentAbility)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {results.clubs.length > 0 && (
            <div className="p-3">
              <div className="px-2 pb-1.5 text-xs font-medium text-slate-500">Klub</div>
              {results.clubs.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    navigateTo('world.clubs_nations');
                    setGlobalSearchOpen(false);
                  }}
                  className="w-full px-2 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/60 flex items-center justify-between text-left cursor-pointer"
                >
                  <ClubBadge career={career} clubId={c.id} clubName={c.name} size={22} textClassName="font-medium" />
                  <span className="text-xs text-slate-500 shrink-0">{c.city} · {c.country}</span>
                </button>
              ))}
            </div>
          )}

          {results.leagues.length > 0 && (
            <div className="p-3">
              <div className="px-2 pb-1.5 text-xs font-medium text-slate-500">Liga</div>
              {results.leagues.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    navigateTo('world.competitions');
                    setGlobalSearchOpen(false);
                  }}
                  className="w-full px-2 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/60 flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="font-medium">{l.name}</span>
                  <span className="text-xs text-slate-500">{l.country} · {l.simMode === 'playable' ? 'Playable' : 'View-Only'}</span>
                </button>
              ))}
            </div>
          )}

          {results.staff.length > 0 && (
            <div className="p-3">
              <div className="px-2 pb-1.5 text-xs font-medium text-slate-500">Staf</div>
              {results.staff.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    navigateTo('club.staff');
                    setGlobalSearchOpen(false);
                  }}
                  className="w-full px-2 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/60 flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="font-medium">{s.name}</span>
                  <span className="text-xs text-slate-500 capitalize">{s.role.replace(/_/g, ' ')}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
