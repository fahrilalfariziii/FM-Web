import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { WORLD_BLUEPRINT_LEAGUES } from '../engine/worldGenerator';
import { ClubCrest } from './ClubCrest';
import type { CareerMode, Club, CurrencyCode, DifficultyLevel, ManagerProfile } from '../engine/types';

const SAMPLE_CLUBS: Array<{ canonicalId: string; leagueId: string; name: string; city: string; p: string; s: string; rep: string; budget: string }> = [
  { canonicalId: 'clb-lg-nus-1-1', leagueId: 'lg-nus-1', name: 'Garuda Nusantara FC', city: 'Jakarta', p: '#dc2626', s: '#ffffff', rep: 'Bintang 4', budget: '€5.8M' },
  { canonicalId: 'clb-lg-nus-1-2', leagueId: 'lg-nus-1', name: 'Bandung Biru United', city: 'Bandung', p: '#1d4ed8', s: '#facc15', rep: 'Bintang 3.5', budget: '€4.9M' },
  { canonicalId: 'clb-lg-nus-1-3', leagueId: 'lg-nus-1', name: 'Surabaya Putra FC', city: 'Surabaya', p: '#16a34a', s: '#ffffff', rep: 'Bintang 3.5', budget: '€4.2M' },
  { canonicalId: 'clb-lg-nus-1-4', leagueId: 'lg-nus-1', name: 'Bali Dewata FC', city: 'Gianyar', p: '#b91c1c', s: '#0f172a', rep: 'Bintang 3.5', budget: '€3.8M' },
  { canonicalId: 'clb-lg-nus-2-1', leagueId: 'lg-nus-2', name: 'Bekasi Patriot FC', city: 'Bekasi', p: '#059669', s: '#ffffff', rep: 'Bintang 2.5', budget: '€1.6M' },
  { canonicalId: 'clb-lg-alb-1-1', leagueId: 'lg-alb-1', name: 'Northbridge City', city: 'Northbridge', p: '#38bdf8', s: '#ffffff', rep: 'Bintang 5', budget: '€24M' },
  { canonicalId: 'clb-lg-alb-1-2', leagueId: 'lg-alb-1', name: 'Redham Athletic', city: 'Redham', p: '#dc2626', s: '#f8fafc', rep: 'Bintang 4.5', budget: '€19M' },
];

export function NewCareerWizard() {
  const { slots, settings, updateSettings, setScreen, createCareer, busy } = useGameStore();
  const [step, setStep] = useState(1);

  const [careerName, setCareerName] = useState('Era Baru PitchCommand');
  const [mode, setMode] = useState<CareerMode>('single-club');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('balanced');
  const [managerName, setManagerName] = useState('Budi Santoso');
  const [managerNationality, setManagerNationality] = useState('Nusantara');
  const [managerAge, setManagerAge] = useState(34);
  const [license, setLicense] = useState<ManagerProfile['license']>('national_a');
  const [experience, setExperience] = useState<ManagerProfile['experience']>('former_pro');
  const [philosophy, setPhilosophy] = useState<Club['philosophy']>('attacking');
  const [playableLeagueIds, setPlayableLeagueIds] = useState<string[]>(['lg-nus-1', 'lg-nus-2', 'lg-alb-1']);
  const [selectedClubId, setSelectedClubId] = useState('clb-lg-nus-1-1');

  const availableClubs = useMemo(
    () => SAMPLE_CLUBS.filter((c) => playableLeagueIds.includes(c.leagueId)),
    [playableLeagueIds]
  );

  const toggleLeague = (id: string) => {
    setPlayableLeagueIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
  };

  const handleConfirm = async () => {
    const slotIndex = slots.length < 5 ? slots.length + 1 : 1;
    await createCareer({
      slotIndex,
      careerName: careerName.trim() || 'Karier PitchCommand',
      mode,
      difficulty,
      managerName: managerName.trim() || 'Manajer',
      managerNationality,
      managerAge: Math.max(22, Math.min(75, managerAge)),
      managerLicense: license,
      managerExperience: experience,
      managerPhilosophy: philosophy,
      playableLeagueIds,
      selectedClubCanonicalId: availableClubs.some((c) => c.canonicalId === selectedClubId)
        ? selectedClubId
        : availableClubs[0]?.canonicalId,
    });
  };

  const selectedClub = SAMPLE_CLUBS.find((c) => c.canonicalId === selectedClubId) ?? availableClubs[0];

  return (
    <div className="min-h-screen bg-[#f4f6f8] dark:bg-[#0b0f14] text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setScreen('title')}
            className="text-sm text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </button>
          <div className="text-xs font-mono text-slate-500">Langkah {step} / 4</div>
        </div>

        <div className="flex items-center gap-2">
          {[1, 2, 3, 4].map((s) => (
            <div key={s} className={`h-1 flex-1 rounded-full ${s <= step ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-800'}`} />
          ))}
        </div>

        <div className="bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          {step === 1 && (
            <>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Profil Manajer & Mode Karier</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Pengalaman dan lisensi memengaruhi reputasi awal serta peluang diterima di klub besar.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-500">Nama Slot Karier</span>
                  <input value={careerName} onChange={(e) => setCareerName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-500">Nama Manajer</span>
                  <input value={managerName} onChange={(e) => setManagerName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-500">Kebangsaan</span>
                  <select value={managerNationality} onChange={(e) => setManagerNationality(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]">
                    {['Nusantara', 'Albion', 'Iberia', 'Valoria', 'Sakura', 'Solaria', 'Nordica'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-500">Usia</span>
                  <input type="number" min={22} max={75} value={managerAge} onChange={(e) => setManagerAge(Number(e.target.value))} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono tabular-nums" />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-500">Lisensi Kepelatihan</span>
                  <select value={license} onChange={(e) => setLicense(e.target.value as ManagerProfile['license'])} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]">
                    <option value="none">Tanpa Lisensi</option>
                    <option value="national_c">Nasional C</option>
                    <option value="national_a">Nasional A</option>
                    <option value="continental_pro">Kontinental Pro</option>
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-500">Latar Belakang Bermain</span>
                  <select value={experience} onChange={(e) => setExperience(e.target.value as ManagerProfile['experience'])} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]">
                    <option value="sunday">Amatir (Reputasi Rendah)</option>
                    <option value="semi_pro">Semi-Profesional</option>
                    <option value="former_pro">Mantan Pemain Pro</option>
                    <option value="international">Bintang Internasional</option>
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-500">Filosofi Utama</span>
                  <select value={philosophy} onChange={(e) => setPhilosophy(e.target.value as Club['philosophy'])} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]">
                    <option value="attacking">Menyerang</option>
                    <option value="possession">Penguasaan Bola</option>
                    <option value="counter">Serangan Balik</option>
                    <option value="youth">Pembinaan Muda</option>
                    <option value="pragmatic">Pragmatis</option>
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-500">Mode Karier</span>
                  <select value={mode} onChange={(e) => setMode(e.target.value as CareerMode)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]">
                    <option value="single-club">Single-Club (Bangun satu klub)</option>
                    <option value="journeyman">Journeyman (Bebas pindah & melamar)</option>
                  </select>
                </label>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Pengaturan Dunia & Liga</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Liga Playable disimulasikan penuh (piala, staf lengkap, replay 2D). Liga View-Only memakai simulasi ringan untuk menjaga kecepatan.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-500">Tingkat Kesulitan & AI</span>
                  <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]">
                    <option value="relaxed">Santai</option>
                    <option value="balanced">Seimbang</option>
                    <option value="challenging">Menantang</option>
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-500">Mata Uang Tampilan</span>
                  <select value={settings.currency} onChange={(e) => updateSettings({ currency: e.target.value as CurrencyCode })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]">
                    <option value="EUR">EUR (€)</option>
                    <option value="IDR">IDR (Rp)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </label>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
                {WORLD_BLUEPRINT_LEAGUES.map((lg) => {
                  const isPlayable = playableLeagueIds.includes(lg.canonicalId);
                  return (
                    <div key={lg.canonicalId} className="px-4 py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-medium">{lg.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {lg.country} · Divisi {lg.tier} · {lg.clubCount} klub · {lg.varEnabled ? 'VAR Aktif' : 'Tanpa VAR'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleLeague(lg.canonicalId)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                          isPlayable
                            ? 'bg-emerald-600/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {isPlayable ? 'Playable' : 'View-Only'}
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Database aktif: Clean Core 2026.1 · Kompatibilitas skema terverifikasi (siap patch Option File).
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Pilih Klub Awal</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Setiap klub memiliki reputasi, anggaran transfer, dan ekspektasi dewan berbeda.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {availableClubs.map((club) => {
                  const active = selectedClubId === club.canonicalId;
                  return (
                    <button
                      key={club.canonicalId}
                      type="button"
                      onClick={() => setSelectedClubId(club.canonicalId)}
                      className={`p-4 rounded-xl border text-left flex items-center gap-3.5 transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/8 dark:bg-emerald-500/10'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <ClubCrest
                        crest={{
                          primaryColor: club.p,
                          secondaryColor: club.s,
                          accentColor: '#facc15',
                          shape: 'shield',
                          pattern: 'stripes',
                          initials: club.name.slice(0, 3).toUpperCase(),
                        }}
                        size={42}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{club.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {club.city} · {club.rep} · Budget {club.budget}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Konfirmasi Dunia & Karier</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Periksa ringkasan pengaturan sebelum membuat database lokal dan jadwal musim perdana.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4 text-sm bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
                <div><span className="text-slate-500">Nama Karier:</span> <span className="font-semibold">{careerName}</span></div>
                <div><span className="text-slate-500">Manajer:</span> <span className="font-semibold">{managerName} ({managerAge} th)</span></div>
                <div><span className="text-slate-500">Mode:</span> <span className="font-semibold">{mode === 'single-club' ? 'Single-Club' : 'Journeyman'}</span></div>
                <div><span className="text-slate-500">Klub Awal:</span> <span className="font-semibold">{selectedClub?.name}</span></div>
                <div><span className="text-slate-500">Liga Playable:</span> <span className="font-semibold font-mono">{playableLeagueIds.length}</span></div>
                <div><span className="text-slate-500">Liga View-Only:</span> <span className="font-semibold font-mono">{WORLD_BLUEPRINT_LEAGUES.length - playableLeagueIds.length}</span></div>
                <div><span className="text-slate-500">Kesulitan:</span> <span className="font-semibold capitalize">{difficulty}</span></div>
                <div><span className="text-slate-500">Tanggal Mulai:</span> <span className="font-semibold font-mono">4 Jul 2026</span></div>
              </div>
            </>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="px-4 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Sebelumnya
            </button>
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(4, s + 1))}
                className="px-5 py-2 text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer inline-flex items-center gap-1.5"
              >
                Lanjut
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirm}
                className="px-6 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer inline-flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                {busy ? 'Membuat Dunia...' : 'Mulai Karier'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
