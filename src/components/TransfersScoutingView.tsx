import { useEffect, useMemo, useState } from 'react';
import { Search, Star, Send, ClipboardList } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { formatDate, formatMoney, formatScoutedCa, overallFromCa, positionToGroup } from '../utils/format';
import type { Player, PositionGroup, TransferType } from '../engine/types';
import { ClubBadge } from './ClubBadge';
import { ConfirmDialog } from './ConfirmDialog';
import { Dialog } from './Dialog';

export function TransfersScoutingView() {
  const {
    career,
    settings,
    setSelectedPlayerId,
    toggleShortlist,
    submitTransferOffer,
    reviseTransferOffer,
    confirmAcceptedTransfer,
    withdrawTransferOffer,
    activeRoute,
    navigateTo,
    sendScoutAssignment,
  } = useGameStore();

  const [tab, setTab] = useState<'search' | 'shortlist' | 'negotiations' | 'scouting' | 'history'>('search');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | PositionGroup>('ALL');
  const [maxPrice, setMaxPrice] = useState<number>(100_000_000);
  const [marketFilter, setMarketFilter] = useState<'all' | 'listed' | 'loan' | 'free'>('listed');
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    details?: Array<{ label: string; value: string }>;
    tone: 'danger' | 'warning' | 'primary';
    confirmLabel: string;
    action: () => void;
  } | null>(null);

  useEffect(() => {
    if (activeRoute === 'transfer.market') {
      setTab('search');
      setMarketFilter('listed');
      setPage(0);
    } else if (activeRoute === 'transfer.search') {
      setTab('search');
      setMarketFilter('all');
      setPage(0);
    } else if (activeRoute === 'transfer.scouting') {
      setTab('scouting');
    } else if (activeRoute === 'transfer.negotiations') {
      setTab('negotiations');
    } else if (activeRoute === 'transfer.history') {
      setTab('history');
    }
  }, [activeRoute]);
  const [page, setPage] = useState(0);

  // Scout assignment form state
  const [scoutRegion, setScoutRegion] = useState('Nusantara');
  const [scoutPos, setScoutPos] = useState<'ALL' | PositionGroup>('ALL');
  const [scoutMaxAge, setScoutMaxAge] = useState(23);
  const [scoutWeeks, setScoutWeeks] = useState(4);

  // Offer modal state
  const [bidPlayer, setBidPlayer] = useState<Player | null>(null);
  const [bidType, setBidType] = useState<TransferType>('permanent');
  const [bidFee, setBidFee] = useState(0);
  const [bidWage, setBidWage] = useState(0);
  const [bidRole, setBidRole] = useState<Player['squadRole']>('regular');
  const [bidInstallments, setBidInstallments] = useState(0);
  const [bidAddOns, setBidAddOns] = useState(0);
  const [bidSellOnPct, setBidSellOnPct] = useState(0);
  const [bidBuyBackFee, setBidBuyBackFee] = useState(0);
  const [exchangePlayerId, setExchangePlayerId] = useState('');

  const userClub = career?.clubs.find((c) => c.id === career.userClubId);
  const clubScouts = career?.staff.filter((s) => s.clubId === career.userClubId && (s.role === 'scout' || s.role === 'chief_scout')) ?? [];
  const [selectedScoutId, setSelectedScoutId] = useState(clubScouts[0]?.id ?? '');

  const marketCounts = useMemo(() => {
    if (!career) return { all: 0, listed: 0, loan: 0, free: 0 };
    let all = 0;
    let listed = 0;
    let loan = 0;
    let free = 0;
    for (const p of career.players) {
      if (p.clubId === career.userClubId) continue;
      all++;
      if (p.transferListed) listed++;
      if (p.loanListed) loan++;
      if (p.clubId === null) free++;
    }
    return { all, listed, loan, free };
  }, [career]);

  const searchResults = useMemo(() => {
    if (!career) return [];
    const q = query.trim().toLowerCase();
    return career.players
      .filter((p) => {
        if (p.clubId === career.userClubId) return false;
        if (q && !p.name.toLowerCase().includes(q) && !p.nationality.toLowerCase().includes(q)) return false;
        if (posFilter !== 'ALL' && positionToGroup(p.primaryPosition) !== posFilter) return false;
        if (p.marketValue > maxPrice) return false;
        if (marketFilter === 'free' && p.clubId !== null) return false;
        if (marketFilter === 'listed' && !p.transferListed) return false;
        if (marketFilter === 'loan' && !p.loanListed) return false;
        return true;
      })
      .sort((a, b) => b.currentAbility - a.currentAbility);
  }, [career, query, posFilter, maxPrice, marketFilter]);

  if (!career || !userClub) return null;

  const pageSize = 25;
  const pagedResults = searchResults.slice(page * pageSize, (page + 1) * pageSize);
  const totalPages = Math.max(1, Math.ceil(searchResults.length / pageSize));
  const currentMonth = parseInt(career.currentDate.slice(5, 7), 10);
  const userLeague = career.leagues.find((l) => l.id === career.userLeagueId);
  const isWindowOpen = (userLeague?.rules.transferWindowMonths ?? [1, 6, 7, 8]).includes(currentMonth);

  const openBidModal = (p: Player) => {
    setBidPlayer(p);
    setBidType(p.clubId ? 'permanent' : 'free');
    setBidFee(p.clubId ? Math.round(p.askingPrice) : 0);
    setBidWage(Math.round(p.contract.wage * 1.15));
    setBidRole('regular');
    setBidInstallments(0);
    setBidAddOns(0);
    setBidSellOnPct(0);
    setBidBuyBackFee(0);
    setExchangePlayerId('');
  };

  const executeSubmitBid = (player: Player) => {
    const fromClub = player.clubId ? career.clubs.find((c) => c.id === player.clubId) : undefined;
    submitTransferOffer({
      playerId: player.id,
      playerName: player.name,
      fromClubId: player.clubId,
      fromClubName: fromClub?.name ?? 'Bebas Transfer',
      toClubId: userClub.id,
      toClubName: userClub.name,
      type: bidType,
      fee: bidType === 'free' || bidType === 'bosman' || bidType === 'loan' ? 0 : bidFee,
      installments: bidInstallments,
      addOns: bidAddOns,
      sellOnPct: bidSellOnPct,
      buyBackFee: bidBuyBackFee,
      exchangePlayerId: bidType === 'exchange' ? exchangePlayerId : undefined,
      wage: bidWage,
      contractYears: 3,
      signingOnFee: Math.round(bidWage * 4),
      agentFee: Math.round(bidWage * 2),
      releaseClause: Math.round(player.marketValue * 2.2),
      rolePromise: bidRole,
      direction: 'incoming',
    });
    setBidPlayer(null);
    setTab('negotiations');
    navigateTo('transfer.negotiations');
  };

  const handleSubmitBid = () => {
    if (!bidPlayer) return;
    const player = bidPlayer;
    const finalFee = bidType === 'free' || bidType === 'bosman' || bidType === 'loan' ? 0 : bidFee;
    const typeLabels: Record<TransferType, string> = {
      permanent: 'Transfer Permanen',
      free: 'Bebas Transfer',
      bosman: 'Bosman',
      loan: 'Pinjaman',
      loan_option: 'Pinjaman + Opsi Beli',
      loan_obligation: 'Pinjaman + Wajib Beli',
      exchange: 'Pertukaran Pemain',
    };
    setConfirmState({
      title: `Ajukan Tawaran untuk ${player.name}?`,
      description: 'Tawaran akan langsung dikirim ke klub pemilik dan agen pemain.',
      tone: 'primary',
      confirmLabel: 'Ya, Kirim Tawaran',
      details: [
        { label: 'Jenis', value: typeLabels[bidType] ?? bidType },
        { label: 'Biaya Transfer', value: finalFee === 0 ? 'Gratis' : formatMoney(finalFee, settings.currency) },
        { label: 'Rencana Gaji', value: `${formatMoney(bidWage, settings.currency)}/mgg` },
        { label: 'Sisa Anggaran', value: formatMoney(Math.max(0, userClub.transferBudget - finalFee), settings.currency) },
      ],
      action: () => executeSubmitBid(player),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="pc-title">Transfer & Scouting Center</h1>
            <button type="button" onClick={() => setSummaryOpen(true)} className="pc-btn">
              <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
              Ringkasan Bursa
            </button>
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Anggaran Transfer: <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">{formatMoney(userClub.transferBudget, settings.currency)}</span> · Jendela Transfer:{' '}
            <span className={isWindowOpen ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-amber-500'}>
              {isWindowOpen ? 'Terbuka' : 'Tutup'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/70">
          {([
            ['search', 'Cari Pemain'],
            ['shortlist', `Shortlist (${career.shortlistIds.length})`],
            ['negotiations', `Negosiasi (${career.transfers.filter((t) => !['completed', 'rejected', 'withdrawn'].includes(t.status)).length})`],
            ['scouting', 'Scouting'],
            ['history', 'Riwayat'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                const routeMap = {
                  search: 'transfer.search',
                  shortlist: 'transfer.scouting',
                  negotiations: 'transfer.negotiations',
                  scouting: 'transfer.scouting',
                  history: 'transfer.history',
                } as const;
                if (id !== 'shortlist') navigateTo(routeMap[id]);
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

      {tab === 'search' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
            {([
              ['listed', `Dijual (${marketCounts.listed})`],
              ['loan', `Dipinjamkan (${marketCounts.loan})`],
              ['free', `Bebas Transfer (${marketCounts.free})`],
              ['all', `Semua Pemain (${marketCounts.all})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => { setMarketFilter(key); setPage(0); }}
                className={`pc-press px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  marketFilter === key
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-[var(--pc-surface)] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-4 bg-white dark:bg-[var(--pc-surface)] border border-slate-200 dark:border-slate-800 rounded-lg grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <label className="block space-y-1 lg:col-span-2">
              <span className="text-xs text-slate-500">Nama atau Kebangsaan</span>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setPage(0); }}
                  placeholder="Cari di database global..."
                  className="bg-transparent text-sm outline-none w-full"
                />
              </div>
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-slate-500">Posisi</span>
              <select
                value={posFilter}
                onChange={(e) => { setPosFilter(e.target.value as typeof posFilter); setPage(0); }}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
              >
                <option value="ALL">Semua Posisi</option>
                <option value="GK">GK</option>
                <option value="DEF">Bertahan</option>
                <option value="MID">Gelandang</option>
                <option value="FWD">Penyerang</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-slate-500">Harga Maks</span>
              <select
                value={maxPrice}
                onChange={(e) => { setMaxPrice(Number(e.target.value)); setPage(0); }}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
              >
                <option value={100_000_000}>Semua Harga</option>
                <option value={500_000}>≤ €500K</option>
                <option value={2_000_000}>≤ €2M</option>
                <option value={5_000_000}>≤ €5M</option>
                <option value={15_000_000}>≤ €15M</option>
              </select>
            </label>
          </div>

          <div className="pc-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50/70 dark:bg-slate-900/40">
                    <th className="py-2.5 pl-4 text-left">Pemain</th>
                    <th className="py-2.5 px-2 text-left">Klub</th>
                    <th className="py-2.5 px-2 text-left">Pos</th>
                    <th className="py-2.5 px-2 text-right">Usia</th>
                    <th className="py-2.5 px-2 text-right">Est. OVR</th>
                    <th className="py-2.5 px-2 text-right">Nilai Pasar</th>
                    <th className="py-2.5 px-2 text-left">Status</th>
                    <th className="py-2.5 px-2 text-right">Harga Minta</th>
                    <th className="py-2.5 pr-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {pagedResults.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-xs text-slate-500">
                        Tidak ada pemain yang sesuai filter saat ini.
                      </td>
                    </tr>
                  ) : pagedResults.map((p) => {
                    const club = career.clubs.find((c) => c.id === p.clubId);
                    const shortlisted = career.shortlistIds.includes(p.id);
                    const statusText = p.clubId === null ? 'Bebas' : p.transferListed ? 'Dijual' : p.loanListed ? 'Pinjaman' : 'Kontrak';
                    const statusColor = p.clubId === null ? 'text-sky-600 dark:text-sky-400' : p.transferListed ? 'text-emerald-600 dark:text-emerald-400' : p.loanListed ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500';
                    return (
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-2.5 pl-4 font-semibold">
                          <button type="button" onClick={() => setSelectedPlayerId(p.id)} className="hover:text-emerald-500 cursor-pointer text-left">
                            {p.name}
                          </button>
                          <div className="text-[11px] font-normal text-slate-500">{p.nationality}</div>
                        </td>
                        <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">
                          <ClubBadge career={career} clubId={club?.id} clubName={club?.name ?? 'Bebas Transfer'} size={18} />
                        </td>
                        <td className="py-2.5 px-2 font-mono">{p.primaryPosition}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.age}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatScoutedCa(p.currentAbility, p.scoutKnowledge)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{formatMoney(p.marketValue, settings.currency)}</td>
                        <td className={`py-2.5 px-2 text-xs font-medium whitespace-nowrap ${statusColor}`}>{statusText}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {p.clubId === null ? 'Gratis' : formatMoney(p.askingPrice, settings.currency)}
                        </td>
                        <td className="py-2.5 pr-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleShortlist(p.id)}
                              aria-label={`Simpan ${p.name} ke shortlist`}
                              className={`p-1 rounded border cursor-pointer ${shortlisted ? 'border-amber-500 text-amber-500' : 'border-slate-300 dark:border-slate-700 text-slate-400'}`}
                            >
                              <Star className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openBidModal(p)}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Tawar
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>Menampilkan {pagedResults.length} dari {searchResults.length} pemain</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 cursor-pointer">Prev</button>
                <span className="font-mono">{page + 1}/{totalPages}</span>
                <button type="button" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'shortlist' && (
        <div className="pc-panel divide-y divide-slate-200 dark:divide-slate-800">
          {career.shortlistIds.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Shortlist masih kosong. Simpan pemain dari hasil pencarian.</div>
          ) : (
            career.shortlistIds.map((id) => {
              const p = career.players.find((pl) => pl.id === id);
              if (!p) return null;
              return (
                <div key={p.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <button type="button" onClick={() => setSelectedPlayerId(p.id)} className="font-semibold text-sm hover:text-emerald-500 cursor-pointer">
                      {p.name}
                    </button>
                    <div className="text-xs text-slate-500">{p.primaryPosition} · {p.age} th · Est OVR {formatScoutedCa(p.currentAbility, p.scoutKnowledge)} · {formatMoney(p.marketValue, settings.currency)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => openBidModal(p)} className="px-3 py-1.5 text-xs font-semibold rounded bg-emerald-600 text-white cursor-pointer">Tawar</button>
                    <button type="button" onClick={() => toggleShortlist(p.id)} className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded cursor-pointer">Hapus</button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'negotiations' && (
        <div className="space-y-3">
          {career.transfers.length === 0 ? (
            <div className="p-8 pc-panel text-center text-sm text-slate-500">
              Belum ada negosiasi aktif. Ajukan tawaran pada pemain incaran.
            </div>
          ) : (
            career.transfers.map((tr) => (
              <div key={tr.id} className="p-4 pc-panel space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold flex flex-wrap items-center gap-1.5">
                      <span>{tr.playerName}</span>
                      <span className="text-xs font-normal text-slate-500 inline-flex items-center gap-1">
                        (<ClubBadge career={career} clubId={tr.fromClubId} clubName={tr.fromClubName} size={15} />
                        <span>→</span>
                        <ClubBadge career={career} clubId={tr.toClubId} clubName={tr.toClubName} size={15} />)
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{tr.stageNotes}</div>
                  </div>
                  <span className="text-xs font-mono font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                    {({ club_stage: 'Tahap Klub', club_counter: 'Tawaran Balik Klub', agent_stage: 'Negosiasi Agen', agent_counter: 'Tawaran Balik Agen', accepted: 'Disepakati', completed: 'Selesai', rejected: 'Ditolak', withdrawn: 'Ditarik' } as Record<string, string>)[tr.status] ?? tr.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-500">
                  <span>Biaya: {formatMoney(tr.fee, settings.currency)}</span>
                  <span>Gaji: {formatMoney(tr.wage, settings.currency)}/mgg</span>
                  <span>Peran: {({ star: 'Bintang', important: 'Penting', regular: 'Reguler', squad: 'Rotasi', fringe: 'Cadangan', youth: 'Akademi' } as Record<string, string>)[tr.rolePromise] ?? tr.rolePromise}</span>
                </div>
                {['club_counter', 'agent_stage', 'agent_counter'].includes(tr.status) && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => reviseTransferOffer(tr.id, tr.fee, tr.wage, tr.rolePromise)}
                      className="px-3 py-1.5 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                    >
                      {tr.status === 'club_counter' ? 'Setujui Counter-Offer Klub' : tr.status === 'agent_counter' ? 'Setujui Gaji Agen' : 'Kirim Tawaran Kontrak ke Agen'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          title: `Tarik Tawaran untuk ${tr.playerName}?`,
                          description: `Negosiasi transfer dengan ${tr.fromClubName} akan dihentikan.`,
                          tone: 'warning',
                          confirmLabel: 'Ya, Tarik Tawaran',
                          action: () => withdrawTransferOffer(tr.id),
                        })
                      }
                      className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded cursor-pointer hover:border-rose-500 hover:text-rose-500 transition-colors"
                    >
                      Tarik Tawaran
                    </button>
                  </div>
                )}
                {tr.status === 'accepted' && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          title: `Resmikan Transfer ${tr.playerName}?`,
                          description: `Dana akan langsung dipotong dari kas klub dan ${tr.playerName} bergabung ke skuad Anda.`,
                          tone: 'primary',
                          confirmLabel: 'Ya, Resmikan',
                          details: [
                            { label: 'Klub Asal', value: tr.fromClubName },
                            { label: 'Biaya Transfer', value: tr.fee === 0 ? 'Gratis' : formatMoney(tr.fee, settings.currency) },
                            { label: 'Gaji', value: `${formatMoney(tr.wage, settings.currency)}/mgg` },
                          ],
                          action: () => confirmAcceptedTransfer(tr.id),
                        })
                      }
                      className="pc-press px-4 py-2 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                    >
                      Konfirmasi & Resmikan Transfer
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'scouting' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 p-5 pc-panel space-y-4">
            <h2 className="text-sm font-semibold">Kirim Penugasan Scout</h2>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-500">Scout</span>
                <select value={selectedScoutId || clubScouts[0]?.id || ''} onChange={(e) => setSelectedScoutId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]">
                  {clubScouts.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} (Judging {s.judging})</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Negara / Wilayah</span>
                <select value={scoutRegion} onChange={(e) => setScoutRegion(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]">
                  <option value="ALL">Semua Negara</option>
                  {['Nusantara', 'Albion', 'Iberia', 'Valoria', 'Sakura', 'Solaria', 'Nordica'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="block space-y-1">
                  <span className="text-slate-500">Posisi</span>
                  <select value={scoutPos} onChange={(e) => setScoutPos(e.target.value as typeof scoutPos)} className="w-full px-2 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]">
                    <option value="ALL">Semua</option>
                    <option value="GK">GK</option>
                    <option value="DEF">DEF</option>
                    <option value="MID">MID</option>
                    <option value="FWD">FWD</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-slate-500">Usia Maks</span>
                  <input type="number" min={16} max={35} value={scoutMaxAge} onChange={(e) => setScoutMaxAge(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent font-mono" />
                </label>
                <label className="block space-y-1">
                  <span className="text-slate-500">Durasi (mgg)</span>
                  <input type="number" min={2} max={12} value={scoutWeeks} onChange={(e) => setScoutWeeks(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent font-mono" />
                </label>
              </div>
              <button
                type="button"
                disabled={!clubScouts.length}
                onClick={() => sendScoutAssignment(selectedScoutId || clubScouts[0]?.id || '', scoutRegion, scoutPos, scoutMaxAge, scoutWeeks)}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Tugaskan ({formatMoney(scoutWeeks * 3500, settings.currency)})
              </button>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="font-semibold">Penugasan Aktif</div>
              {career.scoutingAssignments.length === 0 ? (
                <div className="text-slate-500">Belum ada misi scouting berjalan.</div>
              ) : (
                career.scoutingAssignments.map((a) => (
                  <div key={a.id} className="flex justify-between py-1">
                    <span>{a.scoutName} · {a.region}</span>
                    <span className="font-mono text-slate-500">{a.status === 'active' ? `${a.weeksRemaining} mgg lagi` : 'Selesai'}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-7 pc-panel overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
              Laporan Pemandu Bakat ({career.scoutReports.length})
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
              {career.scoutReports.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">Laporan akan masuk setiap pekan saat penugasan scout aktif.</div>
              ) : (
                career.scoutReports.map((r) => (
                  <div key={r.id} className="p-4 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <button type="button" onClick={() => setSelectedPlayerId(r.playerId)} className="text-sm font-semibold hover:text-emerald-500 cursor-pointer">{r.playerName}</button>
                      <span className={`font-mono font-semibold uppercase ${r.recommendation === 'sign' ? 'text-emerald-500' : r.recommendation === 'monitor' ? 'text-sky-500' : 'text-slate-500'}`}>
                        {({ sign: 'Rekrut', monitor: 'Pantau', avoid: 'Lewati' } as Record<string, string>)[r.recommendation] ?? r.recommendation}
                      </span>
                    </div>
                    <div className="text-slate-500">
                      Keyakinan {r.confidence}% · OVR ~{r.abilityEstimate} · POT ~{r.potentialEstimate} · Kecocokan Taktik {r.tacticalFit}%
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">+ {r.pros.join(', ')} · − {r.cons.join(', ')}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="pc-panel overflow-hidden">
          {career.transferHistory.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Belum ada riwayat transfer selesai.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 pl-4 text-left">Tanggal</th>
                    <th className="py-2.5 px-2 text-left">Pemain</th>
                    <th className="py-2.5 px-2 text-left">Dari → Ke</th>
                    <th className="py-2.5 px-2 text-left">Tipe</th>
                    <th className="py-2.5 pr-4 text-right">Biaya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {career.transferHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 pl-4 font-mono text-slate-500 whitespace-nowrap">{formatDate(h.date, settings.language)}</td>
                      <td className="py-2.5 px-2 font-semibold whitespace-nowrap">{h.playerName}</td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <ClubBadge career={career} clubId={h.fromClubId} clubName={h.fromClubName} size={16} />
                          <span className="text-slate-400">→</span>
                          <ClubBadge career={career} clubId={h.toClubId} clubName={h.toClubName} size={16} />
                        </span>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">{({ permanent: 'Permanen', free: 'Bebas Transfer', bosman: 'Bosman', loan: 'Pinjaman', loan_option: 'Pinjam + Opsi', loan_obligation: 'Pinjam + Wajib' } as Record<string, string>)[h.type] ?? h.type.replace('_', ' ')}</td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums whitespace-nowrap">{h.fee === 0 ? 'Gratis' : formatMoney(h.fee, settings.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Bid Modal */}
      {bidPlayer && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-white dark:bg-[var(--pc-surface)] border border-slate-200 dark:border-slate-700 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold">Ajukan Tawaran: {bidPlayer.name}</h3>
              <p className="text-xs text-slate-500">Nilai pasar {formatMoney(bidPlayer.marketValue, settings.currency)} · Permintaan {formatMoney(bidPlayer.askingPrice, settings.currency)}</p>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-500">Jenis Transfer</span>
                <select value={bidType} onChange={(e) => setBidType(e.target.value as TransferType)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]">
                  {bidPlayer.clubId ? (
                    <>
                      <option value="permanent">Transfer Permanen</option>
                      <option value="exchange">Pertukaran Pemain</option>
                      <option value="loan">Pinjaman</option>
                      <option value="loan_option">Pinjaman + Opsi Beli</option>
                      <option value="loan_obligation">Pinjaman + Wajib Beli</option>
                    </>
                  ) : (
                    <option value="free">Bebas Transfer (Gratis)</option>
                  )}
                </select>
              </label>
              {bidType !== 'free' && bidType !== 'loan' && (
                <label className="block space-y-1">
                  <span className="text-slate-500">{bidType === 'loan_option' ? 'Harga Opsi Beli (€)' : bidType === 'loan_obligation' ? 'Harga Wajib Beli (€)' : 'Biaya Transfer (€)'}</span>
                  <input type="number" value={bidFee} onChange={(e) => setBidFee(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono" />
                </label>
              )}
              {bidType === 'exchange' && (
                <label className="block space-y-1">
                  <span className="text-slate-500">Pemain Penukar dari Skuad Anda</span>
                  <select
                    value={exchangePlayerId}
                    onChange={(e) => setExchangePlayerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                  >
                    <option value="">Pilih pemain</option>
                    {career.players
                      .filter((p) => p.clubId === userClub.id && !p.isYouth)
                      .sort((a, b) => b.currentAbility - a.currentAbility)
                      .map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.primaryPosition} · OVR {overallFromCa(p.currentAbility)})</option>
                      ))}
                  </select>
                </label>
              )}
              {['permanent', 'exchange', 'loan_option', 'loan_obligation'].includes(bidType) && (
                <div className="grid grid-cols-2 gap-2">
                  {bidType === 'permanent' && (
                    <>
                      <label className="block space-y-1">
                        <span className="text-slate-500">Cicilan (tahun)</span>
                        <input type="number" min={0} max={5} value={bidInstallments} onChange={(e) => setBidInstallments(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono" />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-500">Add-on (€)</span>
                        <input type="number" min={0} value={bidAddOns} onChange={(e) => setBidAddOns(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono" />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-500">Sell-on (%)</span>
                        <input type="number" min={0} max={50} value={bidSellOnPct} onChange={(e) => setBidSellOnPct(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono" />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-500">Harga Buy-back (€)</span>
                        <input type="number" min={0} value={bidBuyBackFee} onChange={(e) => setBidBuyBackFee(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono" />
                      </label>
                    </>
                  )}
                </div>
              )}
              <label className="block space-y-1">
                <span className="text-slate-500">Rencana Gaji / Pekan (€)</span>
                <input type="number" value={bidWage} onChange={(e) => setBidWage(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono" />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Janji Peran Skuad</span>
                <select value={bidRole} onChange={(e) => setBidRole(e.target.value as Player['squadRole'])} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]">
                  <option value="star">Pemain Bintang</option>
                  <option value="important">Pemain Penting</option>
                  <option value="regular">Starter Reguler</option>
                  <option value="squad">Rotasi Skuad</option>
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBidPlayer(null)} className="px-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer">Batal</button>
              <button type="button" onClick={handleSubmitBid} className="pc-press px-4 py-2 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer">Kirim Tawaran</button>
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        title="Ringkasan Bursa Transfer"
        description={`Jendela transfer saat ini ${isWindowOpen ? 'terbuka' : 'tertutup'}.`}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setTab('negotiations');
                navigateTo('transfer.negotiations');
                setSummaryOpen(false);
              }}
              className="pc-btn"
            >
              Buka Negosiasi
            </button>
            <button type="button" onClick={() => setSummaryOpen(false)} className="pc-btn pc-btn-primary">
              Tutup
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Anggaran Transfer</div>
            <div className="font-mono font-semibold tabular-nums">{formatMoney(userClub.transferBudget, settings.currency)}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Anggaran Gaji</div>
            <div className="font-mono font-semibold tabular-nums">{formatMoney(userClub.wageBudget, settings.currency)}/mgg</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Shortlist</div>
            <div className="font-mono font-semibold tabular-nums">{career.shortlistIds.length} pemain</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Negosiasi Aktif</div>
            <div className="font-mono font-semibold tabular-nums">
              {career.transfers.filter((t) => !['completed', 'rejected', 'withdrawn'].includes(t.status)).length} tawaran
            </div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)] col-span-2">
            <div className="text-slate-500">Penugasan Scouting</div>
            <div className="font-mono font-semibold tabular-nums">{career.scoutingAssignments.length} aktif</div>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        details={confirmState?.details}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          confirmState?.action();
          setConfirmState(null);
        }}
      />
    </div>
  );
}
