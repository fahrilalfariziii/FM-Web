import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, UserCheck, Upload } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import {
  buildSlotsFromFormation,
  calculateRoleSuitability,
  createStyleInstructions,
  FORMATION_TEMPLATES,
  generateAssistantTacticalAdvice,
  ROLE_LABELS,
} from '../engine/tacticsEngine';
import { TacticExportSchema } from '../engine/schemas';
import { triggerDownloadJson } from '../db/saveManager';
import { overallFromCa } from '../utils/format';
import type { Duty, FormationId, Mentality, PlayerRole, TacticalStyle, TacticPreset } from '../engine/types';
import { EntityPhoto } from './EntityPhoto';
import { Dialog } from './Dialog';

export function TacticsView() {
  const { career, updateTactic, setActiveTactic, addTacticPreset, showToast } = useGameStore();
  const [phaseView, setPhaseView] = useState<'base' | 'inPoss' | 'outPoss'>('base');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(0);
  const [draggingSlotIdx, setDraggingSlotIdx] = useState<number | null>(null);
  const [swapTargetIdx, setSwapTargetIdx] = useState<number | null>(null);
  const [panelTab, setPanelTab] = useState<'team' | 'player' | 'setpieces' | 'analysis'>('team');
  const [briefOpen, setBriefOpen] = useState(false);
  const [draftTactic, setDraftTactic] = useState<TacticPreset | null>(null);
  const pitchRef = useRef<HTMLDivElement>(null);
  const pointerDragRef = useRef<{
    slotIndex: number;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    hasMoved: boolean;
  } | null>(null);

  const squad = useMemo(() => {
    if (!career) return [];
    return career.players.filter((p) => p.clubId === career.userClubId);
  }, [career]);

  const savedTactic = useMemo(() => {
    if (!career) return null;
    return career.tactics.find((t) => t.id === career.activeTacticId) ?? career.tactics[0] ?? null;
  }, [career]);

  useEffect(() => {
    if (!savedTactic) return;
    setDraftTactic(JSON.parse(JSON.stringify(savedTactic)) as TacticPreset);
  }, [savedTactic?.id]);

  if (!career || !savedTactic) return null;

  const activeTactic = draftTactic ?? savedTactic;
  const tacticDirty = JSON.stringify(activeTactic) !== JSON.stringify(savedTactic);

  const playerMap = new Map(squad.map((p) => [p.id, p]));
  const selectedSlot = activeTactic.slots[selectedSlotIdx] ?? activeTactic.slots[0];
  const selectedPlayer = selectedSlot?.playerId ? playerMap.get(selectedSlot.playerId) : undefined;
  const advice = generateAssistantTacticalAdvice(activeTactic, squad);

  const swapPlayersBetweenSlots = (aIdx: number, bIdx: number) => {
    if (aIdx === bIdx) return;
    const nextSlots = activeTactic.slots.map((s) => ({ ...s }));
    const a = nextSlots[aIdx];
    const b = nextSlots[bIdx];
    if (!a || !b) return;
    const tmp = a.playerId;
    a.playerId = b.playerId;
    b.playerId = tmp;
    setDraftTactic({ ...activeTactic, slots: nextSlots });
    showToast('Posisi pemain ditukar.', 'info');
  };

  const assignPlayerToSelectedSlot = (playerId: string) => {
    const nextSlots = activeTactic.slots.map((s) => ({ ...s }));
    const existingIdx = nextSlots.findIndex((s) => s.playerId === playerId);
    if (existingIdx >= 0) {
      swapPlayersBetweenSlots(selectedSlotIdx, existingIdx);
    } else if (nextSlots[selectedSlotIdx]) {
      nextSlots[selectedSlotIdx].playerId = playerId;
      setDraftTactic({ ...activeTactic, slots: nextSlots });
    }
  };

  const handleFormationChange = (formation: Exclude<FormationId, 'custom'>) => {
    const slots = buildSlotsFromFormation(formation, squad);
    setDraftTactic({ ...activeTactic, formation, slots });
    showToast(`Formasi diubah ke ${formation}.`, 'success');
  };

  const handleAutoPick = () => {
    const baseForm: Exclude<FormationId, 'custom'> = activeTactic.formation === 'custom' ? '4-3-3' : activeTactic.formation;
    const slots = buildSlotsFromFormation(baseForm, squad);
    setDraftTactic({ ...activeTactic, slots });
    showToast('Starting XI terbaik dipilih otomatis.', 'success');
  };

  const handleApplyDraft = () => {
    if (!draftTactic) return;
    updateTactic(draftTactic);
    setDraftTactic(JSON.parse(JSON.stringify(draftTactic)) as TacticPreset);
    showToast('Perubahan taktik diterapkan.', 'success');
  };

  const handleCancelDraft = () => {
    setDraftTactic(JSON.parse(JSON.stringify(savedTactic)) as TacticPreset);
    showToast('Perubahan taktik dibatalkan.', 'info');
  };

  const handleDuplicate = () => {
    const copy: TacticPreset = {
      ...JSON.parse(JSON.stringify(activeTactic)),
      id: `${career.userClubId}-tac-${Date.now()}`,
      name: `${activeTactic.name} (Salinan)`,
    };
    addTacticPreset(copy);
  };

  const handleExportTactic = () => {
    triggerDownloadJson(
      {
        format: 'pitchcommand_tactic',
        name: activeTactic.name,
        formation: activeTactic.formation,
        instructions: activeTactic.instructions,
      },
      `tactic-${activeTactic.formation}.json`
    );
    showToast('Taktik diekspor ke JSON.', 'success');
  };

  const handleImportTactic = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = TacticExportSchema.safeParse(parsed);
      if (!res.success) {
        showToast('Format file taktik tidak valid.', 'error');
        return;
      }
      const f = res.data.formation === 'custom' ? '4-3-3' : res.data.formation;
      addTacticPreset({
        id: `${career.userClubId}-tac-${Date.now()}`,
        clubId: career.userClubId,
        name: res.data.name,
        formation: res.data.formation,
        slots: buildSlotsFromFormation(f, squad),
        instructions: res.data.instructions,
        setPieces: activeTactic.setPieces,
        familiarity: 58,
        matchesPlayed: 0,
        wins: 0,
        goalsFor: 0,
        goalsAgainst: 0,
      });
    } catch {
      showToast('Gagal membaca file taktik.', 'error');
    }
    e.target.value = '';
  };

  const starters = activeTactic.slots.slice(0, 11);
  const bench = activeTactic.slots.slice(11);
  const starterPlayers = starters
    .map((s) => (s.playerId ? playerMap.get(s.playerId) : undefined))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const startersFilled = starterPlayers.length;
  const avgStarterOvr = startersFilled > 0
    ? Math.round(starterPlayers.reduce((sum, p) => sum + overallFromCa(p.currentAbility), 0) / startersFilled)
    : 0;
  const assignedIds = new Set(activeTactic.slots.map((s) => s.playerId).filter(Boolean));
  const reserves = squad.filter((p) => !assignedIds.has(p.id) && !p.isYouth);

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="pc-title">Taktik & Strategi</h1>
            <button type="button" onClick={() => setBriefOpen(true)} className="pc-btn">
              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Kesiapan Taktik
            </button>
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Familiaritas taktik: <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">{activeTactic.familiarity}%</span> · Preset {activeTactic.name} · {activeTactic.formation}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih preset taktik"
            value={activeTactic.id}
            onChange={(e) => setActiveTactic(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
          >
            {career.tactics.map((t) => (
              <option key={t.id} value={t.id}>{t.name} ({t.formation})</option>
            ))}
          </select>
          <button type="button" onClick={handleAutoPick} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1 cursor-pointer">
            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Auto-Pick XI
          </button>
          {tacticDirty && (
            <>
              <button type="button" onClick={handleApplyDraft} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white cursor-pointer">
                Terapkan
              </button>
              <button type="button" onClick={handleCancelDraft} className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">
                Batalkan
              </button>
            </>
          )}
          <button type="button" onClick={handleDuplicate} aria-label="Duplikasi taktik" className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <Copy className="w-4 h-4" />
          </button>
          <button type="button" onClick={handleExportTactic} aria-label="Ekspor taktik JSON" className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <Download className="w-4 h-4" />
          </button>
          <label className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" aria-label="Impor taktik JSON">
            <Upload className="w-4 h-4" />
            <input type="file" accept=".json" onChange={handleImportTactic} className="hidden" />
          </label>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Interactive Tactical Board */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/70">
              {([
                ['base', 'Dasar'],
                ['inPoss', 'Menguasai Bola'],
                ['outPoss', 'Tanpa Bola'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPhaseView(id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    phaseView === id ? 'bg-white dark:bg-[var(--pc-surface)] shadow-sm text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              aria-label="Pilih formasi"
              value={activeTactic.formation}
              onChange={(e) => handleFormationChange(e.target.value as Exclude<FormationId, 'custom'>)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
            >
              {Object.keys(FORMATION_TEMPLATES).map((f) => (
                <option key={f} value={f}>Formasi {f}</option>
              ))}
            </select>
          </div>

          <div className="text-[11px] text-slate-500">
            Klik pemain untuk memilih & melihat peran · Seret ke ruang kosong untuk mengatur posisi · Seret tepat ke pemain lain untuk menukar posisi.
          </div>

          {/* Pitch Container (horizontal desktop attack left -> right) */}
          <div
            ref={pitchRef}
            className="relative w-full aspect-[16/10] rounded-xl overflow-hidden border border-emerald-900/60 select-none touch-none"
            style={{
              background: 'repeating-linear-gradient(90deg, #166534 0%, #166534 10%, #15803d 10%, #15803d 20%)',
            }}
          >
            {/* SVG Pitch Markings */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 62" preserveAspectRatio="none">
              <rect x="2" y="2" width="96" height="58" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="0.4" />
              <line x1="50" y1="2" x2="50" y2="60" stroke="rgba(255,255,255,0.55)" strokeWidth="0.35" />
              <circle cx="50" cy="31" r="8" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.35" />
              <rect x="2" y="14" width="14" height="34" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.35" />
              <rect x="84" y="14" width="14" height="34" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.35" />
              <rect x="2" y="22" width="5" height="18" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.35" />
              <rect x="93" y="22" width="5" height="18" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.35" />
            </svg>

            {/* Draggable / Clickable Player Nodes */}
            {starters.map((slot) => {
              const p = slot.playerId ? playerMap.get(slot.playerId) : undefined;
              const rawX = phaseView === 'inPoss' ? slot.inPossX : phaseView === 'outPoss' ? slot.outPossX : slot.baseX;
              const rawY = phaseView === 'inPoss' ? slot.inPossY : phaseView === 'outPoss' ? slot.outPossY : slot.baseY;
              const x = slot.positionLabel === 'GK' ? Math.max(8.5, Math.min(22, rawX)) : Math.max(7, Math.min(93, rawX));
              const y = slot.positionLabel === 'GK' ? Math.max(24, Math.min(76, rawY)) : Math.max(8, Math.min(92, rawY));
              const isDraggingThis = draggingSlotIdx === slot.slotIndex;
              const isSwapTarget = swapTargetIdx === slot.slotIndex;
              const fit = p ? calculateRoleSuitability(p, slot.positionLabel, slot.role) : 0;
              const isSelected = selectedSlotIdx === slot.slotIndex;

              return (
                <button
                  key={slot.slotIndex}
                  type="button"
                  onPointerDown={(event) => {
                    if (event.pointerType === 'mouse' && event.button !== 0) return;
                    event.preventDefault();
                    pointerDragRef.current = {
                      slotIndex: slot.slotIndex,
                      pointerId: event.pointerId,
                      startClientX: event.clientX,
                      startClientY: event.clientY,
                      startX: x,
                      startY: y,
                      hasMoved: false,
                    };
                    setSwapTargetIdx(null);
                    try {
                      event.currentTarget.setPointerCapture(event.pointerId);
                    } catch {
                      // Ignore environments without pointer capture support
                    }
                  }}
                  onPointerMove={(event) => {
                    const drag = pointerDragRef.current;
                    if (!drag || drag.slotIndex !== slot.slotIndex || drag.pointerId !== event.pointerId || !pitchRef.current) return;
                    const dx = event.clientX - drag.startClientX;
                    const dy = event.clientY - drag.startClientY;
                    if (!drag.hasMoved) {
                      if (Math.hypot(dx, dy) < 6) return;
                      drag.hasMoved = true;
                      setDraggingSlotIdx(slot.slotIndex);
                      setSelectedSlotIdx(slot.slotIndex);
                    }
                    const rect = pitchRef.current.getBoundingClientRect();
                    const isGk = slot.positionLabel === 'GK';
                    const rawNextX = drag.startX + (dx / rect.width) * 100;
                    const rawNextY = drag.startY + (dy / rect.height) * 100;
                    const nextX = Math.round((isGk ? Math.max(8.5, Math.min(22, rawNextX)) : Math.max(7, Math.min(93, rawNextX))) * 10) / 10;
                    const nextY = Math.round((isGk ? Math.max(24, Math.min(76, rawNextY)) : Math.max(8, Math.min(92, rawNextY))) * 10) / 10;

                    // Detect drop-swap proximity against another starter slot
                    let nearestIdx: number | null = null;
                    let nearestDist = 7.0;
                    for (const other of starters) {
                      if (other.slotIndex === slot.slotIndex) continue;
                      const ox = phaseView === 'inPoss' ? other.inPossX : phaseView === 'outPoss' ? other.outPossX : other.baseX;
                      const oy = phaseView === 'inPoss' ? other.inPossY : phaseView === 'outPoss' ? other.outPossY : other.baseY;
                      const dist = Math.hypot(ox - nextX, oy - nextY);
                      if (dist < nearestDist) {
                        nearestDist = dist;
                        nearestIdx = other.slotIndex;
                      }
                    }
                    setSwapTargetIdx(nearestIdx);

                    setDraftTactic((prev) => {
                      const base = prev ?? savedTactic;
                      return {
                        ...base,
                        slots: base.slots.map((candidate) =>
                          candidate.slotIndex === slot.slotIndex
                            ? phaseView === 'inPoss'
                              ? { ...candidate, inPossX: nextX, inPossY: nextY }
                              : phaseView === 'outPoss'
                                ? { ...candidate, outPossX: nextX, outPossY: nextY }
                                : { ...candidate, baseX: nextX, baseY: nextY }
                            : candidate
                        ),
                      };
                    });
                  }}
                  onPointerUp={(event) => {
                    const drag = pointerDragRef.current;
                    if (!drag || drag.slotIndex !== slot.slotIndex || drag.pointerId !== event.pointerId) return;
                    try {
                      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                        event.currentTarget.releasePointerCapture(event.pointerId);
                      }
                    } catch {
                      // ignore
                    }
                    if (!drag.hasMoved) {
                      setSelectedSlotIdx(slot.slotIndex);
                    } else if (swapTargetIdx !== null && swapTargetIdx !== slot.slotIndex) {
                      // Swap players while restoring dragged slot to its original coordinates
                      const originX = drag.startX;
                      const originY = drag.startY;
                      const targetIdx = swapTargetIdx;
                      setDraftTactic((prev) => {
                        const base = prev ?? savedTactic;
                        const nextSlots = base.slots.map((s) => ({ ...s }));
                        const a = nextSlots.find((s) => s.slotIndex === slot.slotIndex);
                        const b = nextSlots.find((s) => s.slotIndex === targetIdx);
                        if (a && b) {
                          const tmp = a.playerId;
                          a.playerId = b.playerId;
                          b.playerId = tmp;
                          if (phaseView === 'inPoss') {
                            a.inPossX = originX;
                            a.inPossY = originY;
                          } else if (phaseView === 'outPoss') {
                            a.outPossX = originX;
                            a.outPossY = originY;
                          } else {
                            a.baseX = originX;
                            a.baseY = originY;
                          }
                        }
                        return { ...base, slots: nextSlots };
                      });
                      setSelectedSlotIdx(targetIdx);
                      showToast('Posisi pemain ditukar.', 'info');
                    }
                    pointerDragRef.current = null;
                    setDraggingSlotIdx(null);
                    setSwapTargetIdx(null);
                  }}
                  onPointerCancel={(event) => {
                    const drag = pointerDragRef.current;
                    if (!drag || drag.slotIndex !== slot.slotIndex) return;
                    try {
                      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                        event.currentTarget.releasePointerCapture(event.pointerId);
                      }
                    } catch {
                      // ignore
                    }
                    if (drag.hasMoved) {
                      const originX = drag.startX;
                      const originY = drag.startY;
                      setDraftTactic((prev) => {
                        const base = prev ?? savedTactic;
                        return {
                          ...base,
                          slots: base.slots.map((candidate) =>
                            candidate.slotIndex === slot.slotIndex
                              ? phaseView === 'inPoss'
                                ? { ...candidate, inPossX: originX, inPossY: originY }
                                : phaseView === 'outPoss'
                                  ? { ...candidate, outPossX: originX, outPossY: originY }
                                  : { ...candidate, baseX: originX, baseY: originY }
                              : candidate
                          ),
                        };
                      });
                    }
                    pointerDragRef.current = null;
                    setDraggingSlotIdx(null);
                    setSwapTargetIdx(null);
                  }}
                  style={{ left: `${x}%`, top: `${y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center touch-none select-none cursor-grab active:cursor-grabbing group focus:outline-none ${
                    isDraggingThis
                      ? 'z-30 scale-110 transition-none'
                      : isSwapTarget
                        ? 'z-25 scale-110 transition-transform duration-150'
                        : isSelected
                          ? 'z-20 scale-105 sm:scale-110 transition-[left,top,transform] duration-200'
                          : 'z-10 transition-[left,top,transform] duration-200'
                  }`}
                >
                  <div
                    className={`w-6 h-6 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-mono text-[10px] sm:text-xs font-bold border-[1.5px] sm:border-2 shadow-md ${
                      slot.positionLabel === 'GK'
                        ? 'bg-amber-500 text-slate-950 border-white'
                        : 'bg-slate-950/90 text-white border-emerald-400'
                    } ${
                      isSwapTarget
                        ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-emerald-800'
                        : isSelected
                          ? 'ring-2 ring-white ring-offset-1 sm:ring-offset-2 ring-offset-emerald-800'
                          : ''
                    }`}
                  >
                    {p ? (
                      <EntityPhoto
                        career={career}
                        kind="face"
                        canonicalId={p.canonicalId}
                        name={p.name}
                        size={30}
                        className="border border-white/80"
                      />
                    ) : '?'}
                  </div>
                  <div className="mt-0.5 sm:mt-1 px-1 sm:px-1.5 py-0.5 rounded bg-slate-950/85 text-white text-[8px] sm:text-[10px] leading-none sm:leading-tight whitespace-nowrap max-w-[54px] sm:max-w-[92px] truncate">
                    {p ? p.name.split(' ').slice(-1)[0] : slot.positionLabel}
                  </div>
                  <div className="hidden sm:block text-[9px] font-mono text-white/90 drop-shadow mt-0.5">
                    {slot.positionLabel}{p ? ` · ${fit}%` : ''}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Bench & Reserves Swap Strip */}
          <div className="pc-panel p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-500">
              Pemain Cadangan (klik atau seret ke slot lapangan untuk menukar)
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {bench.map((slot) => {
                const p = slot.playerId ? playerMap.get(slot.playerId) : undefined;
                if (!p) return null;
                return (
                  <button
                    key={slot.slotIndex}
                    type="button"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-500 flex items-center justify-between text-xs text-left cursor-pointer"
                    onClick={() => swapPlayersBetweenSlots(selectedSlotIdx, slot.slotIndex)}
                  >
                    <span className="flex items-center gap-2 truncate font-medium">
                      <EntityPhoto career={career} kind="face" canonicalId={p.canonicalId} name={p.name} size={26} />
                      <span className="truncate">
                      <span className="font-mono text-slate-400 mr-1.5">{p.primaryPosition}</span>
                      {p.name}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0 ml-2">
                      {overallFromCa(p.currentAbility)} · {p.fitness}%
                    </span>
                  </button>
                );
              })}
            </div>
            {reserves.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 mr-1">Skuad Luar:</span>
                {reserves.slice(0, 6).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => assignPlayerToSelectedSlot(p.id)}
                    className="px-2.5 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-800 hover:border-emerald-500 cursor-pointer"
                  >
                    {p.primaryPosition} {p.name.split(' ').slice(-1)[0]} ({overallFromCa(p.currentAbility)})
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls Panel */}
        <div className="lg:col-span-5 pc-panel overflow-hidden">
          <div className="p-2 border-b border-slate-200 dark:border-slate-800 grid grid-cols-4 gap-1">
            {([
              ['team', 'Tim'],
              ['player', 'Individu'],
              ['setpieces', 'Bola Mati'],
              ['analysis', 'Analisis'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPanelTab(id)}
                className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  panelTab === id ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-4 text-xs max-h-[68vh] overflow-y-auto">
            {panelTab === 'team' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-slate-500">Gaya Bermain</span>
                    <select
                      value={activeTactic.instructions.style}
                      onChange={(e) => {
                        const style = e.target.value as TacticalStyle;
                        setDraftTactic({ ...activeTactic, instructions: createStyleInstructions(style) });
                      }}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                    >
                      <option value="gegenpress">Gegenpress</option>
                      <option value="possession">Possession</option>
                      <option value="counter">Counter-Attack</option>
                      <option value="direct">Direct Play</option>
                      <option value="wing_play">Wing Play</option>
                      <option value="balanced">Balanced</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-500">Mentalitas</span>
                    <select
                      value={activeTactic.instructions.mentality}
                      onChange={(e) =>
                        setDraftTactic({
                          ...activeTactic,
                          instructions: { ...activeTactic.instructions, mentality: e.target.value as Mentality },
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                    >
                      <option value="very_defensive">Sangat Defensif</option>
                      <option value="defensive">Defensif</option>
                      <option value="balanced">Seimbang</option>
                      <option value="positive">Positif</option>
                      <option value="attacking">Menyerang</option>
                      <option value="very_attacking">Sangat Menyerang</option>
                    </select>
                  </label>
                </div>

                {([
                  ['Tempo', 'tempo'],
                  ['Lebar Serangan', 'width'],
                  ['Umpan Langsung', 'passingDirectness'],
                  ['Intensitas Pressing', 'pressingIntensity'],
                  ['Garis Pertahanan', 'defensiveLine'],
                  ['Buang Waktu', 'timeWasting'],
                ] as const).map(([label, key]) => (
                  <label key={key} className="block space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">{label}</span>
                      <span className="font-mono font-semibold">{activeTactic.instructions[key]}/5</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={activeTactic.instructions[key]}
                      onChange={(e) =>
                        setDraftTactic({
                          ...activeTactic,
                          instructions: { ...activeTactic.instructions, [key]: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-emerald-600"
                    />
                  </label>
                ))}

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {([
                    ['Perangkap Offside', 'offsideTrap'],
                    ['Counter-Press', 'counterPress'],
                    ['Regroup Cepat', 'regroup'],
                    ['Build-up Belakang', 'buildUpFromBack'],
                    ['Overlap Kiri', 'overlapLeft'],
                    ['Overlap Kanan', 'overlapRight'],
                    ['Umpan Silang Dini', 'earlyCrosses'],
                    ['Underlap', 'underlap'],
                  ] as const).map(([label, key]) => (
                    <label key={key} className="flex items-center gap-2 py-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeTactic.instructions[key]}
                        onChange={(e) =>
                          setDraftTactic({
                            ...activeTactic,
                            instructions: { ...activeTactic.instructions, [key]: e.target.checked },
                          })
                        }
                        className="accent-emerald-600"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </>
            )}

            {panelTab === 'player' && selectedSlot && (
              <div className="space-y-4">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                  <div className="font-semibold text-sm">{selectedPlayer?.name ?? 'Slot Kosong'}</div>
                  <div className="text-slate-500 mt-0.5">
                    Slot {selectedSlot.positionLabel} · Kecocokan peran{' '}
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      {selectedPlayer ? calculateRoleSuitability(selectedPlayer, selectedSlot.positionLabel, selectedSlot.role) : 0}%
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-slate-500">Peran (Role)</span>
                    <select
                      value={selectedSlot.role}
                      onChange={(e) => {
                        const nextSlots = activeTactic.slots.map((s) =>
                          s.slotIndex === selectedSlot.slotIndex ? { ...s, role: e.target.value as PlayerRole } : s
                        );
                        setDraftTactic({ ...activeTactic, slots: nextSlots });
                      }}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                    >
                      {Object.entries(ROLE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-500">Tugas (Duty)</span>
                    <select
                      value={selectedSlot.duty}
                      onChange={(e) => {
                        const nextSlots = activeTactic.slots.map((s) =>
                          s.slotIndex === selectedSlot.slotIndex ? { ...s, duty: e.target.value as Duty } : s
                        );
                        setDraftTactic({ ...activeTactic, slots: nextSlots });
                      }}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                    >
                      <option value="defend">Defend</option>
                      <option value="support">Support</option>
                      <option value="attack">Attack</option>
                    </select>
                  </label>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <label className="flex items-center justify-between">
                    <span className="text-slate-500">Risiko Umpan</span>
                    <select
                      value={selectedSlot.instructions.passingRisk}
                      onChange={(e) => {
                        const nextSlots = activeTactic.slots.map((s) =>
                          s.slotIndex === selectedSlot.slotIndex
                            ? { ...s, instructions: { ...s.instructions, passingRisk: e.target.value as 'safe' | 'standard' | 'risky' } }
                            : s
                        );
                        setDraftTactic({ ...activeTactic, slots: nextSlots });
                      }}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                    >
                      <option value="safe">Aman</option>
                      <option value="standard">Standar</option>
                      <option value="risky">Lebih Berisiko</option>
                    </select>
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="text-slate-500">Pressing Individu</span>
                    <select
                      value={selectedSlot.instructions.pressing}
                      onChange={(e) => {
                        const nextSlots = activeTactic.slots.map((s) =>
                          s.slotIndex === selectedSlot.slotIndex
                            ? { ...s, instructions: { ...s.instructions, pressing: e.target.value as 'less' | 'standard' | 'more' } }
                            : s
                        );
                        setDraftTactic({ ...activeTactic, slots: nextSlots });
                      }}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                    >
                      <option value="less">Kurangi</option>
                      <option value="standard">Standar</option>
                      <option value="more">Agresif</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedSlot.instructions.roam}
                      onChange={(e) => {
                        const nextSlots = activeTactic.slots.map((s) =>
                          s.slotIndex === selectedSlot.slotIndex
                            ? { ...s, instructions: { ...s.instructions, roam: e.target.checked } }
                            : s
                        );
                        setDraftTactic({ ...activeTactic, slots: nextSlots });
                      }}
                      className="accent-emerald-600"
                    />
                    Bebas bergerak dari posisi (Roam from position)
                  </label>
                </div>
              </div>
            )}

            {panelTab === 'setpieces' && (
              <div className="space-y-3">
                {([
                  ['Eksekutor Penalti', 'penaltyTakerId'],
                  ['Tendangan Bebas', 'freeKickTakerId'],
                  ['Sudut Kiri', 'cornerLeftTakerId'],
                  ['Sudut Kanan', 'cornerRightTakerId'],
                ] as const).map(([label, key]) => (
                  <label key={key} className="block space-y-1">
                    <span className="text-slate-500">{label}</span>
                    <select
                      value={activeTactic.setPieces[key] ?? ''}
                      onChange={(e) =>
                        setDraftTactic({
                          ...activeTactic,
                          setPieces: { ...activeTactic.setPieces, [key]: e.target.value || null },
                        })
                      }
                      className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                    >
                      {squad.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.primaryPosition} · SP {p.attributes.setPieces})</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            )}

            {panelTab === 'analysis' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-semibold text-sm">Catatan Asisten Manajer</div>
                  {advice.map((tip, i) => (
                    <div key={i} className="text-slate-600 dark:text-slate-300 leading-relaxed">• {tip}</div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Laga Dipakai</div>
                    <div className="font-mono text-lg font-bold tabular-nums">{activeTactic.matchesPlayed}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Menang</div>
                    <div className="font-mono text-lg font-bold tabular-nums text-emerald-500">{activeTactic.wins}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Dialog
        open={briefOpen}
        onClose={() => setBriefOpen(false)}
        title="Kesiapan Taktik & Starting XI"
        description={`${activeTactic.name} (${activeTactic.formation})`}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                handleAutoPick();
                setBriefOpen(false);
              }}
              className="pc-btn"
            >
              Auto-Pick XI
            </button>
            <button type="button" onClick={() => setBriefOpen(false)} className="pc-btn pc-btn-primary">
              Tutup
            </button>
          </>
        }
      >
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Familiaritas</div>
            <div className="font-mono font-semibold tabular-nums">{activeTactic.familiarity}%</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Starter Terisi</div>
            <div className="font-mono font-semibold tabular-nums">{startersFilled}/11</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Rata-rata OVR</div>
            <div className="font-mono font-semibold tabular-nums">{startersFilled > 0 ? avgStarterOvr : '-'}</div>
          </div>
        </div>
        {advice.length > 0 ? (
          <ul className="space-y-1.5 text-xs list-disc pl-4">
            {advice.map((tip, i) => (
              <li key={i}>{tip}</li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-emerald-600 dark:text-emerald-400">
            Tidak ada catatan kritis dari asisten manajer. Starting XI siap dipakai.
          </p>
        )}
      </Dialog>
    </div>
  );
}
