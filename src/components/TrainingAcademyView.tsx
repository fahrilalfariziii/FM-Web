import { useEffect, useState } from 'react';
import { HeartPulse, UserPlus } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { overallFromCa } from '../utils/format';
import type { Player, TrainingFocusType } from '../engine/types';
import { Dialog } from './Dialog';

const SESSION_OPTIONS: Array<{ id: TrainingFocusType; label: string }> = [
  { id: 'balanced', label: 'Seimbang' },
  { id: 'attacking', label: 'Penyerangan' },
  { id: 'defending', label: 'Pertahanan' },
  { id: 'technical', label: 'Teknikal' },
  { id: 'tactical', label: 'Taktik' },
  { id: 'physical', label: 'Fisik' },
  { id: 'mental', label: 'Mental' },
  { id: 'goalkeeping', label: 'Kiper' },
  { id: 'setPieces', label: 'Bola Mati' },
  { id: 'matchPrep', label: 'Persiapan Laga' },
  { id: 'recovery', label: 'Pemulihan' },
  { id: 'rest', label: 'Istirahat' },
];

export function TrainingAcademyView() {
  const {
    career,
    updateTrainingIntensity,
    updateTrainingDaySlot,
    updatePlayerTrainingFocus,
    promoteYouthPlayer,
    triggerManualYouthIntake,
    activeRoute,
    navigateTo,
    setSelectedPlayerId,
  } = useGameStore();
  const [tab, setTab] = useState<'schedule' | 'individual' | 'medical' | 'academy'>(
    activeRoute === 'squad.academy' ? 'academy' : 'schedule'
  );
  const [statusOpen, setStatusOpen] = useState(false);

  useEffect(() => {
    if (activeRoute === 'squad.academy') setTab('academy');
    else if (activeRoute === 'squad.training' && tab === 'academy') setTab('schedule');
  }, [activeRoute]);

  if (!career) return null;
  const squad = career.players.filter((p) => p.clubId === career.userClubId && !p.isYouth);
  const youth = career.players.filter((p) => p.clubId === career.userClubId && p.isYouth);
  const injured = career.players.filter((p) => p.clubId === career.userClubId && p.injury);
  const academyFac = career.facilities.find((f) => f.clubId === career.userClubId && f.type === 'academy');
  const trainingFac = career.facilities.find((f) => f.clubId === career.userClubId && f.type === 'training');
  const medicalFac = career.facilities.find((f) => f.clubId === career.userClubId && f.type === 'medical');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="pc-title">Latihan, Medis & Akademi</h1>
            <button type="button" onClick={() => setStatusOpen(true)} className="pc-btn">
              <HeartPulse className="w-3.5 h-3.5" aria-hidden="true" />
              Status Latihan
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{career.training.lastReportSummary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/70">
          {([
            ['schedule', 'Jadwal Tim'],
            ['individual', 'Individu'],
            ['medical', `Medis (${injured.length})`],
            ['academy', `Akademi (${youth.length})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                if (id === 'academy') navigateTo('squad.academy');
                else navigateTo('squad.training');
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

      {tab === 'schedule' && (
        <div className="space-y-4">
          <div className="p-4 pc-panel flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold">Intensitas Latihan Mingguan</div>
              <div className="text-xs text-slate-500">Risiko cedera saat ini: <span className="font-medium">{({ low: 'Rendah', normal: 'Sedang', medium: 'Sedang', high: 'Tinggi' } as Record<string, string>)[career.training.injuryRiskLevel.toLowerCase()] ?? career.training.injuryRiskLevel}</span></div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(['low', 'normal', 'high'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => updateTrainingIntensity(level)}
                  className={`px-3 py-1.5 text-xs font-medium rounded capitalize cursor-pointer ${
                    career.training.intensity === level ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {level === 'low' ? 'Ringan' : level === 'normal' ? 'Normal' : 'Berat'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-7 gap-3">
            {career.training.days.map((d) => (
              <div key={d.dayIndex} className="p-3 pc-panel space-y-2.5 text-xs">
                <div className="font-semibold text-sm border-b border-slate-100 dark:border-slate-800 pb-1.5">{d.dayName}</div>
                <label className="block space-y-1">
                  <span className="text-slate-500">Pagi</span>
                  <select
                    value={d.morning}
                    onChange={(e) => updateTrainingDaySlot(d.dayIndex, 'morning', e.target.value as TrainingFocusType)}
                    className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                  >
                    {SESSION_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-slate-500">Sore</span>
                  <select
                    value={d.afternoon}
                    onChange={(e) => updateTrainingDaySlot(d.dayIndex, 'afternoon', e.target.value as TrainingFocusType)}
                    className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                  >
                    {SESSION_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'individual' && (
        <div className="pc-panel overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50/70 dark:bg-slate-900/40">
                <th className="py-2.5 pl-4 text-left">Pemain</th>
                <th className="py-2.5 px-2 text-left">Pos</th>
                <th className="py-2.5 px-2 text-right">Usia</th>
                <th className="py-2.5 px-2 text-right">OVR / POT</th>
                <th className="py-2.5 pr-4 text-right">Fokus Latihan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {squad.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 pl-4 font-semibold">
                    <button type="button" onClick={() => setSelectedPlayerId(p.id)} className="hover:text-emerald-500 cursor-pointer">{p.name}</button>
                  </td>
                  <td className="py-2.5 px-2 font-mono">{p.primaryPosition}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.age}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {overallFromCa(p.currentAbility)} / {overallFromCa(p.potentialAbility)}
                  </td>
                  <td className="py-2.5 pr-4 text-right">
                    <select
                      aria-label={`Fokus latihan ${p.name}`}
                      value={p.trainingFocus}
                      onChange={(e) => updatePlayerTrainingFocus(p.id, e.target.value as Player['trainingFocus'])}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                    >
                      <option value="balanced">Seimbang</option>
                      <option value="attacking">Penyerangan</option>
                      <option value="defending">Pertahanan</option>
                      <option value="technical">Teknikal</option>
                      <option value="physical">Fisik</option>
                      <option value="mental">Mental</option>
                      <option value="goalkeeping">Kiper</option>
                      <option value="setPieces">Bola Mati</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'medical' && (
        <div className="pc-panel divide-y divide-slate-200 dark:divide-slate-800">
          {injured.length === 0 ? (
            <div className="p-8 text-center text-sm text-emerald-600 dark:text-emerald-400">Seluruh skuad dalam kondisi fit. Tidak ada pemain cedera.</div>
          ) : (
            injured.map((p) => (
              <div key={p.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <div className="text-sm font-semibold">{p.name} <span className="font-mono text-slate-400">({p.primaryPosition})</span></div>
                  <div className="text-rose-500 mt-0.5">{p.injury?.type} · tingkat {p.injury?.severity}</div>
                </div>
                <div className="font-mono text-slate-500">Pulih ~{Math.ceil(p.injury?.weeksRemaining ?? 1)} pekan</div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'academy' && (
        <div className="space-y-4">
          <div className="p-5 pc-panel flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold">Akademi Muda · Level {academyFac?.level ?? 4}/10</div>
              <div className="text-xs text-slate-500 mt-0.5">Youth Intake otomatis berlangsung setiap Pekan 32. Anda juga dapat menjalankan uji coba bakat tambahan.</div>
            </div>
            <button
              type="button"
              onClick={triggerManualYouthIntake}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Jalankan Youth Intake
            </button>
          </div>

          <div className="pc-panel divide-y divide-slate-200 dark:divide-slate-800">
            {youth.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">Belum ada pemain di tim akademi.</div>
            ) : (
              youth.map((p) => (
                <div key={p.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <button type="button" onClick={() => setSelectedPlayerId(p.id)} className="text-sm font-semibold hover:text-emerald-500 cursor-pointer">{p.name}</button>
                    <div className="text-slate-500 mt-0.5">
                      {p.primaryPosition} · {p.age} th · OVR {overallFromCa(p.currentAbility)} · POT {overallFromCa(p.potentialAbility)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => promoteYouthPlayer(p.id)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-500/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                  >
                    Promosikan
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <Dialog
        open={statusOpen}
        onClose={() => setStatusOpen(false)}
        title="Status Latihan, Medis & Akademi"
        description={career.training.lastReportSummary}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setTab('medical');
                navigateTo('squad.training');
                setStatusOpen(false);
              }}
              className="pc-btn"
            >
              Buka Medis
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('academy');
                navigateTo('squad.academy');
                setStatusOpen(false);
              }}
              className="pc-btn"
            >
              Buka Akademi
            </button>
            <button type="button" onClick={() => setStatusOpen(false)} className="pc-btn pc-btn-primary">
              Tutup
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Intensitas Latihan</div>
            <div className="font-semibold capitalize">{career.training.intensity}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Risiko Cedera</div>
            <div className="font-semibold">{career.training.injuryRiskLevel}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Fasilitas Latihan</div>
            <div className="font-mono font-semibold tabular-nums">Level {trainingFac?.level ?? '-'}/10</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Fasilitas Medis</div>
            <div className="font-mono font-semibold tabular-nums">Level {medicalFac?.level ?? '-'}/10</div>
          </div>
        </div>
        <div className="text-xs space-y-1">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            Pemain Cedera ({injured.length})
          </div>
          {injured.length === 0 ? (
            <p className="text-slate-500">Seluruh skuad fit.</p>
          ) : (
            <ul className="space-y-1 text-slate-600 dark:text-slate-300">
              {injured.slice(0, 6).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{p.name}</span>
                  <span className="font-mono text-rose-500 shrink-0">~{Math.ceil(p.injury?.weeksRemaining ?? 1)} pekan</span>
                </li>
              ))}
              {injured.length > 6 && <li className="text-slate-500">+{injured.length - 6} pemain lain</li>}
            </ul>
          )}
        </div>
      </Dialog>
    </div>
  );
}
