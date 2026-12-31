import { useEffect, useRef, useState } from 'react';
import { Database, Download, Upload, ShieldCheck } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { OptionFileSchema } from '../engine/schemas';
import { exportCareerToGzipBytes, importCareerFromGzipBytes, triggerDownloadBytes, triggerDownloadJson } from '../db/saveManager';
import type { CurrencyCode, OptionFilePatch, VisualQuality } from '../engine/types';
import { Dialog } from './Dialog';

export function ModEditorView() {
  const {
    career,
    settings,
    updateSettings,
    applyPatch,
    togglePatchEnabled,
    updateEntityInline,
    importCareerState,
    activeRoute,
    navigateTo,
    showToast,
  } = useGameStore();

  const [tab, setTab] = useState<'mods' | 'editor' | 'save' | 'settings'>('mods');
  const [dataOpen, setDataOpen] = useState(false);

  useEffect(() => {
    const map: Record<string, typeof tab> = {
      'data.option_file': 'mods',
      'data.editor': 'editor',
      'data.saves': 'save',
      'data.settings': 'settings',
    };
    if (map[activeRoute]) setTab(map[activeRoute]);
  }, [activeRoute]);
  const [editorKind, setEditorKind] = useState<'club' | 'player' | 'league'>('club');
  const [editClubName, setEditClubName] = useState('');
  const [editClubBalance, setEditClubBalance] = useState<string>('');
  const [editPlayerId, setEditPlayerId] = useState('');
  const [editPlayerName, setEditPlayerName] = useState('');
  const [editPlayerCa, setEditPlayerCa] = useState<number>(120);
  const modFileRef = useRef<HTMLInputElement>(null);
  const saveFileRef = useRef<HTMLInputElement>(null);

  if (!career) return null;
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const userLeague = career.leagues.find((l) => l.id === career.userLeagueId)!;

  const handleImportOptionFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      showToast('Ukuran file melebihi batas aman 15 MB.', 'error');
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      const res = OptionFileSchema.safeParse(parsed);
      if (!res.success) {
        showToast('Validasi skema Option File gagal. Tidak ada data aktif yang diubah.', 'error');
        return;
      }
      const patch: OptionFilePatch = {
        id: `patch-${Date.now()}`,
        name: res.data.name,
        type: res.data.type,
        version: res.data.version,
        author: res.data.author,
        description: res.data.description,
        enabled: true,
        priority: career.optionFiles.length + 1,
        appliedAt: career.currentDate,
        summary: `Tipe ${res.data.type} v${res.data.version}`,
        changesCount: 0,
        payload: res.data,
        conflicts: [],
      };
      applyPatch(patch);
    } catch {
      showToast('File JSON mod tidak dapat dibaca.', 'error');
    }
    e.target.value = '';
  };

  const handleExportSamplePatch = () => {
    triggerDownloadJson(
      {
        format: 'pitchcommand_option_file',
        type: 'delta_patch',
        name: 'Contoh Delta Patch Komunitas',
        version: '1.0.0',
        author: 'PitchCommand Community',
        description: 'Contoh aman untuk mengubah nama klub/stadion dan aturan liga berbasis canonical ID.',
        clubs: [{ canonicalId: userClub.canonicalId, stadiumName: `${userClub.stadiumName} Arena`, reputation: Math.min(10000, userClub.reputation + 150) }],
        leagues: [{ canonicalId: userLeague.canonicalId, varEnabled: true, subsAllowed: 5 }],
      },
      'sample-pitchcommand-patch.json'
    );
    showToast('Contoh file patch JSON diekspor.', 'success');
  };

  const handleExportSave = () => {
    const bytes = exportCareerToGzipBytes(career);
    triggerDownloadBytes(bytes, `pitchcommand-${career.name.toLowerCase().replace(/\s+/g, '-')}-s${career.season}.json.gz`);
    showToast('Save .json.gz berhasil diekspor.', 'success');
  };

  const handleImportSave = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    const res = importCareerFromGzipBytes(buf);
    if (res.ok) await importCareerState(res.state);
    else showToast(res.error, 'error');
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="pc-title">Option File, Editor & Pengaturan</h1>
          <button type="button" onClick={() => setDataOpen(true)} className="pc-btn">
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            Pusat Data
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/70">
          {([
            ['mods', 'Option File & MOD'],
            ['editor', 'Editor Database'],
            ['save', 'Backup Save'],
            ['settings', 'Pengaturan'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                const routeMap = {
                  mods: 'data.option_file',
                  editor: 'data.editor',
                  save: 'data.saves',
                  settings: 'data.settings',
                } as const;
                navigateTo(routeMap[id]);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === id ? 'bg-white dark:bg-[var(--pc-surface)] text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'mods' && (
        <div className="space-y-4">
          <div className="p-5 pc-panel space-y-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <div className="text-sm font-semibold">Validasi Mod Aman (Zero Executable Code)</div>
                <p className="text-slate-500">
                  Semua Base Database, Delta Patch, dan Visual Asset Pack divalidasi dengan skema Zod berbasis <span className="font-mono">canonicalId</span>. Hanya gambar PNG/WebP/AVIF yang diizinkan.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <button type="button" onClick={() => modFileRef.current?.click()} className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Impor Option File / Patch (.json)
              </button>
              <button type="button" onClick={handleExportSamplePatch} className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                <Download className="w-3.5 h-3.5" />
                Unduh Contoh Patch JSON
              </button>
              <input ref={modFileRef} type="file" accept=".json" onChange={handleImportOptionFile} className="hidden" />
            </div>
          </div>

          <div className="pc-panel divide-y divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3 text-sm font-semibold">Daftar Patch Terpasang ({career.optionFiles.length})</div>
            {career.optionFiles.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">Belum ada patch komunitas diterapkan. Aplikasi berjalan dengan database Clean Core 2026.1.</div>
            ) : (
              career.optionFiles.map((pf) => (
                <div key={pf.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="text-sm font-semibold">{pf.name} <span className="font-mono text-xs text-slate-500">v{pf.version}</span></div>
                    <div className="text-slate-500 mt-0.5">{pf.type} · {pf.changesCount} perubahan · {pf.conflicts.length} konflik · Oleh {pf.author}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => togglePatchEnabled(pf.id)}
                    className={`px-3 py-1 rounded border cursor-pointer ${
                      pf.enabled ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {pf.enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'editor' && (
        <div className="p-5 pc-panel space-y-4">
          <div className="flex items-center gap-2">
            {(['club', 'player', 'league'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setEditorKind(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer capitalize ${
                  editorKind === k ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                Edit {k === 'club' ? 'Klub' : k === 'player' ? 'Pemain' : 'Liga'}
              </button>
            ))}
          </div>

          {editorKind === 'club' && (
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-500">Nama Klub ({userClub.canonicalId})</span>
                <input value={editClubName || userClub.name} onChange={(e) => setEditClubName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Saldo Kas (€)</span>
                <input
                  type="number"
                  value={editClubBalance !== '' ? editClubBalance : String(userClub.balance)}
                  onChange={(e) => setEditClubBalance(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
                />
              </label>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    const parsedBal = editClubBalance !== '' ? Number(editClubBalance) : userClub.balance;
                    updateEntityInline('club', userClub.id, {
                      name: editClubName.trim() || userClub.name,
                      balance: Number.isFinite(parsedBal) ? parsedBal : userClub.balance,
                    });
                    setEditClubName('');
                    setEditClubBalance('');
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  Simpan Perubahan Klub
                </button>
              </div>
            </div>
          )}

          {editorKind === 'player' && (
            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-500">Pilih Pemain Skuad</span>
                <select
                  value={editPlayerId}
                  onChange={(e) => {
                    setEditPlayerId(e.target.value);
                    const found = career.players.find((p) => p.id === e.target.value);
                    if (found) {
                      setEditPlayerName(found.name);
                      setEditPlayerCa(found.currentAbility);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                >
                  <option value="">-- Pilih pemain --</option>
                  {career.players.filter((p) => p.clubId === userClub.id).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.primaryPosition})</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Nama Baru</span>
                <input value={editPlayerName} onChange={(e) => setEditPlayerName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Current Ability (1-200)</span>
                <input type="number" min={1} max={200} value={editPlayerCa} onChange={(e) => setEditPlayerCa(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono" />
              </label>
              <div>
                <button
                  type="button"
                  disabled={!editPlayerId}
                  onClick={() => updateEntityInline('player', editPlayerId, { name: editPlayerName, currentAbility: Math.max(1, Math.min(200, editPlayerCa)) })}
                  className="px-4 py-2 rounded-lg bg-emerald-600 disabled:opacity-40 text-white font-semibold cursor-pointer"
                >
                  Simpan Pemain
                </button>
              </div>
            </div>
          )}

          {editorKind === 'league' && (
            <div className="space-y-3 text-xs">
              <div className="text-slate-500">Aturan JSON untuk <span className="font-semibold text-slate-800 dark:text-slate-200">{userLeague.name}</span>:</div>
              <pre className="p-3 rounded-lg bg-slate-950 text-emerald-300 font-mono text-[11px] overflow-x-auto">
                {JSON.stringify(userLeague.rules, null, 2)}
              </pre>
              <button
                type="button"
                onClick={() => updateEntityInline('league', userLeague.id, { rules: { ...userLeague.rules, varEnabled: !userLeague.rules.varEnabled } })}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                Toggle VAR ({userLeague.rules.varEnabled ? 'Aktif' : 'Nonaktif'})
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'save' && (
        <div className="p-5 pc-panel space-y-4">
          <div>
            <h2 className="text-sm font-semibold">Ekspor & Impor Backup Karier (.json.gz)</h2>
            <p className="text-xs text-slate-500 mt-1">
              Seluruh state karier dikompresi dengan gzip dan dilindungi checksum integritas. Skema v{career.schemaVersion}.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={handleExportSave} className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer">
              <Download className="w-4 h-4" />
              Ekspor Save (.json.gz)
            </button>
            <button type="button" onClick={() => saveFileRef.current?.click()} className="px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-4 h-4" />
              Impor Save (.json.gz)
            </button>
            <input ref={saveFileRef} type="file" accept=".gz,.json,application/gzip,application/json" onChange={handleImportSave} className="hidden" />
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="p-5 pc-panel grid sm:grid-cols-2 gap-4 text-xs">
          <label className="block space-y-1">
            <span className="text-slate-500">Tema Antarmuka</span>
            <select value={settings.theme} onChange={(e) => updateSettings({ theme: e.target.value as 'dark' | 'light' })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]">
              <option value="dark">Gelap (Dark Mode)</option>
              <option value="light">Terang (Light Mode)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-slate-500">Bahasa</span>
            <select value={settings.language} onChange={(e) => updateSettings({ language: e.target.value as 'id' | 'en' })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]">
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-slate-500">Mata Uang</span>
            <select value={settings.currency} onChange={(e) => updateSettings({ currency: e.target.value as CurrencyCode })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]">
              <option value="EUR">EUR (€)</option>
              <option value="IDR">IDR (Rp)</option>
              <option value="GBP">GBP (£)</option>
              <option value="USD">USD ($)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-slate-500">Kualitas Visual Match Engine</span>
            <select value={settings.visualQuality} onChange={(e) => updateSettings({ visualQuality: e.target.value as VisualQuality })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]">
              <option value="high">Tinggi (60 FPS)</option>
              <option value="medium">Sedang</option>
              <option value="low">Hemat Daya</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-slate-500">Detail Simulasi Pertandingan</span>
            <select value={settings.simDetail} onChange={(e) => updateSettings({ simDetail: e.target.value as 'full' | 'balanced' | 'fast' })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]">
              <option value="full">Penuh (1x, Full Match)</option>
              <option value="balanced">Seimbang (2x, Extended Highlights)</option>
              <option value="fast">Cepat (4x, Key Highlights)</option>
            </select>
          </label>
          <label className="flex items-center gap-2 cursor-pointer pt-2">
            <input type="checkbox" checked={settings.audioEnabled} onChange={(e) => updateSettings({ audioEnabled: e.target.checked })} className="accent-emerald-600" />
            Efek suara pertandingan (Web Audio)
          </label>
          <label className="flex items-center gap-2 cursor-pointer pt-2">
            <input type="checkbox" checked={settings.reducedMotion} onChange={(e) => updateSettings({ reducedMotion: e.target.checked })} className="accent-emerald-600" />
            Kurangi animasi (Reduced Motion)
          </label>
        </div>
      )}

      <Dialog
        open={dataOpen}
        onClose={() => setDataOpen(false)}
        title="Pusat Data & Cadangan"
        description="Impor Save menimpa karier aktif saat ini. Ekspor aman dilakukan kapan saja."
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                handleExportSave();
              }}
              className="pc-btn"
            >
              Ekspor Save (.json.gz)
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('save');
                navigateTo('data.saves');
                setDataOpen(false);
              }}
              className="pc-btn"
            >
              Buka Tab Backup
            </button>
            <button type="button" onClick={() => setDataOpen(false)} className="pc-btn pc-btn-primary">
              Tutup
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Nama Karier</div>
            <div className="font-semibold truncate">{career.name}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Musim / Pekan</div>
            <div className="font-mono font-semibold tabular-nums">S{career.season} · W{career.currentWeek}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Patch Terpasang</div>
            <div className="font-mono font-semibold tabular-nums">{career.optionFiles.length}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Skema Save</div>
            <div className="font-mono font-semibold tabular-nums">v{career.schemaVersion}</div>
          </div>
        </div>
        <p className="text-xs text-slate-500 leading-relaxed">
          Semua data tersimpan lokal di IndexedDB. File Option File dan Save divalidasi dengan skema Zod sebelum diterapkan.
        </p>
      </Dialog>
    </div>
  );
}
