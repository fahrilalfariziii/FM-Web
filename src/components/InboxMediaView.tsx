import { useMemo, useState } from 'react';
import { CheckCircle2, MailOpen } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { formatDate } from '../utils/format';
import type { NewsCategory } from '../engine/types';
import { Dialog } from './Dialog';

export function InboxMediaView() {
  const { career, settings, markNewsRead, answerNewsChoice, setSelectedPlayerId, setNegotiatingPlayerId, setActiveFixtureId, setActiveView } = useGameStore();
  const [filter, setFilter] = useState<'all' | 'urgent' | NewsCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(career?.news[0]?.id ?? null);
  const [digestOpen, setDigestOpen] = useState(false);

  const filtered = useMemo(() => {
    if (!career) return [];
    return career.news.filter((n) => {
      if (filter === 'all') return true;
      if (filter === 'urgent') return n.actionRequired && !n.resolved;
      return n.category === filter;
    });
  }, [career, filter]);

  if (!career) return null;
  const activeItem = filtered.find((n) => n.id === selectedId) ?? filtered[0] ?? null;
  const unreadNews = career.news.filter((n) => !n.read);
  const pendingResponses = career.news.filter((n) => n.actionRequired && !n.resolved);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="pc-title">Inbox, Berita & Konferensi Pers</h1>
            <button type="button" onClick={() => setDigestOpen(true)} className="pc-btn">
              <MailOpen className="w-3.5 h-3.5" aria-hidden="true" />
              Ringkasan Inbox{unreadNews.length > 0 ? ` (${unreadNews.length})` : ''}
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Hubungan media manajer: <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{career.manager.mediaRelation}/100</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/70">
          {[
            { id: 'all', label: 'Semua' },
            { id: 'urgent', label: 'Perlu Aksi' },
            { id: 'media', label: 'Media' },
            { id: 'transfer', label: 'Transfer' },
            { id: 'match', label: 'Laga' },
            { id: 'board', label: 'Dewan' },
            { id: 'injury', label: 'Medis' },
            { id: 'youth', label: 'Akademi' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white dark:bg-[var(--pc-surface)] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 pc-panel divide-y divide-slate-200 dark:divide-slate-800 max-h-[68vh] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Tidak ada pesan pada kategori ini.</div>
          ) : (
            filtered.map((n) => {
              const selected = activeItem?.id === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(n.id);
                    markNewsRead(n.id);
                  }}
                  className={`w-full p-4 text-left transition-colors cursor-pointer ${
                    selected ? 'bg-emerald-500/8' : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="capitalize">{n.category}{n.actionRequired && !n.resolved ? ' · Perlu Respon' : ''}</span>
                    <span className="font-mono">{formatDate(n.date, settings.language)}</span>
                  </div>
                  <div className={`text-sm mt-1 ${!n.read ? 'font-semibold' : 'font-medium'}`}>{n.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5 truncate">{n.sender}</div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7 pc-panel p-6 space-y-5">
          {activeItem ? (
            <>
              <div className="space-y-1.5 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="text-xs text-slate-500">
                  {activeItem.sender ?? 'Sistem'} · {formatDate(activeItem.date, settings.language)} · <span className="capitalize">{activeItem.category}</span>
                  {activeItem.credibility !== undefined && ` · Kredibilitas Rumor ${activeItem.credibility}%`}
                </div>
                <h2 className="text-lg font-bold tracking-tight">{activeItem.title}</h2>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-prose">
                {activeItem.body}
              </p>

              {(activeItem.relatedPlayerId || activeItem.relatedMatchId) && (
                <div className="flex flex-wrap gap-2">
                  {activeItem.relatedPlayerId && (
                    <>
                      <button
                        type="button"
                        onClick={() => setSelectedPlayerId(activeItem.relatedPlayerId!)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Buka Profil Pemain
                      </button>
                      {career.players.some((p) => p.id === activeItem.relatedPlayerId && p.clubId === career.userClubId) && (
                        <button
                          type="button"
                          onClick={() => setNegotiatingPlayerId(activeItem.relatedPlayerId!)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                        >
                          Negosiasi Kontrak
                        </button>
                      )}
                    </>
                  )}
                  {activeItem.relatedMatchId && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFixtureId(activeItem.relatedMatchId!);
                        setActiveView('match');
                      }}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Lihat Laporan Laga
                    </button>
                  )}
                </div>
              )}

              {activeItem.choices && activeItem.choices.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="text-xs font-semibold text-slate-500">
                    {activeItem.resolved ? 'Keputusan sudah diambil' : 'Pilih tanggapan Anda:'}
                  </div>
                  {activeItem.resolved ? (
                    <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Tanggapan Anda telah diterapkan dan memengaruhi moral, media, atau kepercayaan dewan.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {activeItem.choices.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => answerNewsChoice(activeItem.id, c.id)}
                          className="w-full p-3.5 text-left rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-500/5 transition-colors cursor-pointer"
                        >
                          <div className="text-sm font-semibold">{c.label}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{c.effectSummary}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500">Pilih pesan untuk membaca detailnya.</div>
          )}
        </div>
      </div>

      <Dialog
        open={digestOpen}
        onClose={() => setDigestOpen(false)}
        title="Ringkasan Inbox"
        description={`${unreadNews.length} belum dibaca · ${pendingResponses.length} menunggu respon`}
        footer={
          <>
            <button
              type="button"
              disabled={unreadNews.length === 0}
              onClick={() => {
                unreadNews.forEach((n) => markNewsRead(n.id));
              }}
              className="pc-btn"
            >
              Tandai Semua Dibaca
            </button>
            <button type="button" onClick={() => setDigestOpen(false)} className="pc-btn pc-btn-primary">
              Tutup
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Belum Dibaca</div>
            <div className="font-mono font-semibold tabular-nums">{unreadNews.length}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Perlu Respon</div>
            <div className="font-mono font-semibold tabular-nums">{pendingResponses.length}</div>
          </div>
        </div>
        {unreadNews.length === 0 ? (
          <p className="text-xs text-slate-500">Semua pesan sudah dibaca.</p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {unreadNews.slice(0, 8).map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-2 py-1 border-b border-[var(--pc-border)] last:border-0">
                <span className="truncate font-medium">{n.title}</span>
                <span className="capitalize text-slate-500 shrink-0">{n.category}</span>
              </li>
            ))}
            {unreadNews.length > 8 && (
              <li className="text-slate-500">+{unreadNews.length - 8} pesan lain</li>
            )}
          </ul>
        )}
      </Dialog>
    </div>
  );
}
