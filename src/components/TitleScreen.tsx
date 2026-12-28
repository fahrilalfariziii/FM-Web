import { useRef, useState } from 'react';
import { FolderOpen, Moon, Plus, Sun, Trash2, Upload, Edit3, Check, X } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { importCareerFromGzipBytes } from '../db/saveManager';
import { formatDate } from '../utils/format';

export function TitleScreen() {
  const {
    slots,
    settings,
    updateSettings,
    setScreen,
    loadCareer,
    renameCareer,
    deleteCareer,
    importCareerState,
    quickStartDemoCareer,
    showToast,
  } = useGameStore();

  const fileRef = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    const res = importCareerFromGzipBytes(buf);
    if (res.ok) {
      await importCareerState(res.state);
    } else {
      showToast(res.error, 'error');
    }
    e.target.value = '';
  };

  return (
    <div className="min-h-screen bg-[#f4f6f8] dark:bg-[#0b0f14] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Clean top bar */}
      <header className="w-full px-6 py-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <svg width="28" height="28" viewBox="0 0 36 36" aria-hidden="true">
            <rect width="36" height="36" rx="8" fill="#059669" />
            <circle cx="18" cy="18" r="9" fill="none" stroke="#ffffff" strokeWidth="2.2" />
            <line x1="18" y1="6" x2="18" y2="30" stroke="#ffffff" strokeWidth="2" />
            <circle cx="18" cy="18" r="2.2" fill="#ffffff" />
          </svg>
          <span className="font-[var(--font-display)] text-2xl font-bold tracking-tight">PitchCommand</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => updateSettings({ language: settings.language === 'id' ? 'en' : 'id' })}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            {settings.language === 'id' ? 'ID' : 'EN'}
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            aria-label={settings.theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            className="p-2 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main focal layout */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 lg:py-16 grid lg:grid-cols-12 gap-12 items-start">
        <section className="lg:col-span-7 space-y-8">
          <div className="space-y-4">
            <h1 className="font-[var(--font-display)] text-5xl sm:text-6xl font-bold tracking-tight leading-[1.02] text-balance">
              Kendalikan Klub. Kuasai Taktik. Bangun Dinasti.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
              Simulasi manajer sepak bola single-player offline-first dengan match engine 2D real-time,
              negosiasi transfer dua tahap, scouting fog-of-war, akademi pemain muda, dan dukungan Option File.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={() => setScreen('wizard')}
              className="px-6 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Karier Baru
            </button>
            {slots.length > 0 ? (
              <button
                type="button"
                onClick={() => loadCareer(slots[0].id)}
                className="px-5 py-3 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FolderOpen className="w-4 h-4" />
                Lanjutkan ({slots[0].clubName})
              </button>
            ) : (
              <button
                type="button"
                onClick={quickStartDemoCareer}
                className="px-5 py-3 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                Mulai Cepat (Garuda Nusantara)
              </button>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="px-4 py-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800/60 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Impor Save (.json.gz)
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".gz,.json,application/gzip,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-6 text-sm">
            <div>
              <div className="font-mono text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">2D Live</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Match Engine + Instant Result</div>
            </div>
            <div>
              <div className="font-mono text-xl font-semibold tabular-nums">8 Liga</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Playable & View-Only</div>
            </div>
            <div>
              <div className="font-mono text-xl font-semibold tabular-nums">5 Slot</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Penyimpanan IndexedDB Lokal</div>
            </div>
            <div>
              <div className="font-mono text-xl font-semibold tabular-nums">100%</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Offline & Option File Aman</div>
            </div>
          </div>
        </section>

        {/* Career Slots Panel */}
        <section className="lg:col-span-5 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Slot Karier Tersimpan</h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">{slots.length}/5</span>
          </div>

          {slots.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Belum ada karier tersimpan di perangkat ini.
              </p>
              <button
                type="button"
                onClick={() => setScreen('wizard')}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Buat karier pertama Anda
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {slots.map((slot) => (
                <div key={slot.id} className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                  <div className="min-w-0 flex-1">
                    {editingId === slot.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="px-2 py-1 text-sm bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded w-full"
                          aria-label="Nama karier baru"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await renameCareer(slot.id, editName);
                            setEditingId(null);
                          }}
                          aria-label="Simpan nama"
                          className="p-1 text-emerald-600 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Batal"
                          className="p-1 text-slate-500 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => loadCareer(slot.id)}
                        className="text-left w-full cursor-pointer"
                      >
                        <div className="text-sm font-semibold truncate">{slot.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {slot.clubName} · {slot.leagueName} · {formatDate(slot.currentDate, settings.language)}
                        </div>
                      </button>
                    )}
                  </div>

                  {confirmDeleteId === slot.id ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCareer(slot.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1 text-xs font-medium bg-rose-600 text-white rounded cursor-pointer"
                      >
                        Hapus
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(slot.id);
                          setEditName(slot.name);
                        }}
                        aria-label={`Ubah nama ${slot.name}`}
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(slot.id)}
                        aria-label={`Hapus ${slot.name}`}
                        className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="px-5 py-3 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Data disimpan lokal di browser. Ekspor file backup <span className="font-mono">.json.gz</span> secara berkala agar aman dari penghapusan data situs.
          </div>
        </section>
      </main>
    </div>
  );
}
