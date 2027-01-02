import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Camera, Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { INVESTMENT_ASSET_TYPES, LIABILITY_TYPES, formatMoney } from '../../lib/financeHelpers';
import { DateInput } from '../ui/DateTimeInputs';
import { ConfirmDialog, EmptyState, ModalShell } from '../ui/LifePrimitives';
import type { FinanceOverviewPayload, InvestmentRow, LiabilityRow } from './FinanceTypes';

interface Props {
  data: FinanceOverviewPayload;
  currency: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const InvestmentsNetWorthTab: React.FC<Props> = ({ data, currency, onRefresh, onNotify }) => {
  const { netWorth, investments, liabilities, netWorthSnapshots } = data;
  const [assetModal, setAssetModal] = useState(false);
  const [editingAsset, setEditingAsset] = useState<InvestmentRow | null>(null);
  const [liabModal, setLiabModal] = useState(false);
  const [editingLiab, setEditingLiab] = useState<LiabilityRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'asset' | 'liab'; id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Asset form
  const [aName, setAName] = useState('');
  const [aSymbol, setASymbol] = useState('');
  const [aType, setAType] = useState<InvestmentRow['assetType']>('mutual_fund');
  const [aQty, setAQty] = useState('1');
  const [aCost, setACost] = useState('');
  const [aValue, setAValue] = useState('');
  const [aRealized, setARealized] = useState('0');
  const [aPurchaseDate, setAPurchaseDate] = useState('');
  const [aInstitution, setAInstitution] = useState('');
  const [aNotes, setANotes] = useState('');

  // Liability form
  const [lName, setLName] = useState('');
  const [lType, setLType] = useState<LiabilityRow['liabilityType']>('other');
  const [lAmount, setLAmount] = useState('');
  const [lRate, setLRate] = useState('0');
  const [lDue, setLDue] = useState('');
  const [lNotes, setLNotes] = useState('');

  const openNewAsset = () => {
    setEditingAsset(null);
    setAName(''); setASymbol(''); setAType('mutual_fund'); setAQty('1'); setACost(''); setAValue(''); setARealized('0'); setAPurchaseDate(''); setAInstitution(''); setANotes('');
    setAssetModal(true);
  };

  const openEditAsset = (r: InvestmentRow) => {
    setEditingAsset(r);
    setAName(r.name); setASymbol(r.symbol || ''); setAType(r.assetType); setAQty(String(r.quantity)); setACost(String(r.purchaseAmount)); setAValue(String(r.currentValue)); setARealized(String(r.realizedGainLoss || 0)); setAPurchaseDate(r.purchaseDate || ''); setAInstitution(r.institution || ''); setANotes(r.notes || '');
    setAssetModal(true);
  };

  const openNewLiab = () => {
    setEditingLiab(null);
    setLName(''); setLType('other'); setLAmount(''); setLRate('0'); setLDue(''); setLNotes('');
    setLiabModal(true);
  };

  const openEditLiab = (r: LiabilityRow) => {
    setEditingLiab(r);
    setLName(r.name); setLType(r.liabilityType); setLAmount(String(r.amount)); setLRate(String(r.interestRate || 0)); setLDue(r.dueDate || ''); setLNotes(r.notes || '');
    setLiabModal(true);
  };

  const saveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: aName.trim(),
        symbol: aSymbol.trim(),
        assetType: aType,
        quantity: Number(aQty || 1),
        purchaseAmount: Number(aCost || 0),
        currentValue: Number(aValue || 0),
        realizedGainLoss: Number(aRealized || 0),
        purchaseDate: aPurchaseDate || null,
        institution: aInstitution.trim(),
        lastValuatedAt: getTodayIsoIst(),
        notes: aNotes,
      };
      const res = editingAsset
        ? await authFetch(`/api/finance/investments/${editingAsset.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : await authFetch('/api/finance/investments', { method: 'POST', body: JSON.stringify(payload) });
      if (!res.ok) throw new Error('Could not save asset');
      setAssetModal(false);
      await onRefresh();
      onNotify(editingAsset ? 'Asset valuation updated.' : 'Asset added.');
    } catch {
      onNotify('Failed to save asset.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const saveLiab = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: lName.trim(),
        liabilityType: lType,
        amount: Number(lAmount || 0),
        interestRate: Number(lRate || 0),
        dueDate: lDue || null,
        notes: lNotes,
      };
      const res = editingLiab
        ? await authFetch(`/api/finance/liabilities/${editingLiab.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : await authFetch('/api/finance/liabilities', { method: 'POST', body: JSON.stringify(payload) });
      if (!res.ok) throw new Error('Could not save liability');
      setLiabModal(false);
      await onRefresh();
      onNotify(editingLiab ? 'Liability updated.' : 'Liability added.');
    } catch {
      onNotify('Failed to save liability.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const saveSnapshot = async () => {
    setBusy(true);
    try {
      const res = await authFetch('/api/finance/net-worth/snapshots', {
        method: 'POST',
        body: JSON.stringify({ date: getTodayIsoIst(), notes: 'Manual balance sheet snapshot' }),
      });
      if (!res.ok) throw new Error('Snapshot failed');
      await onRefresh();
      onNotify(`Saved net worth snapshot for ${formatDate(getTodayIsoIst())}.`);
    } catch {
      onNotify('Failed to save snapshot.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const endpoint =
        deleteTarget.kind === 'asset'
          ? `/api/finance/investments/${deleteTarget.id}`
          : `/api/finance/liabilities/${deleteTarget.id}`;
      const res = await authFetch(endpoint, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setDeleteTarget(null);
      await onRefresh();
      onNotify('Deleted successfully.');
    } catch {
      onNotify('Delete failed.', 'err');
    }
  };

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">Net Worth</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--text-primary)]">{formatMoney(netWorth.netWorth, currency)}</p>
          <p className="text-[11px] text-[var(--text-secondary)]">Assets − Liabilities</p>
        </div>
        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">Total Assets</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--accent-sage)]">{formatMoney(netWorth.totalAssets, currency)}</p>
          <p className="text-[11px] text-[var(--text-secondary)]">Manual valuations</p>
        </div>
        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">Total Liabilities</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--accent-rose)]">{formatMoney(netWorth.totalLiabilities, currency)}</p>
          <p className="text-[11px] text-[var(--text-secondary)]">Loans & payables</p>
        </div>
        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">Unrealized Gain / Loss</p>
          <p className={`font-mono-num text-xl font-semibold ${netWorth.totalUnrealizedGainLoss >= 0 ? 'text-[var(--accent-sage)]' : 'text-[var(--accent-rose)]'}`}>
            {formatMoney(netWorth.totalUnrealizedGainLoss, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">Cost {formatMoney(netWorth.totalCostBasis, currency)}</p>
        </div>
        <div className="life-card p-4 space-y-1 col-span-2 lg:col-span-1">
          <p className="text-[11px] text-[var(--text-muted)]">Realized Gain / Loss</p>
          <p className={`font-mono-num text-xl font-semibold ${netWorth.totalRealizedGainLoss >= 0 ? 'text-[var(--accent-sage)]' : 'text-[var(--accent-rose)]'}`}>
            {formatMoney(netWorth.totalRealizedGainLoss, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">From closed positions</p>
        </div>
      </div>

      {/* Honest Valuation Notice */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
          <Info className="h-4 w-4 text-[var(--accent-lavender)] shrink-0 mt-0.5" />
          <p>
            Asset valuations are updated manually (no live market quotes are invented). Transfers between your own accounts never count as income or spending.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={saveSnapshot} disabled={busy} className="life-btn-secondary text-xs">
            <Camera className="h-3.5 w-3.5" /> Save Snapshot
          </button>
          <button type="button" onClick={openNewLiab} className="life-btn-secondary text-xs">
            <Plus className="h-3.5 w-3.5" /> Add Liability
          </button>
          <button type="button" onClick={openNewAsset} className="life-btn-primary text-xs">
            <Plus className="h-3.5 w-3.5" /> Add Asset
          </button>
        </div>
      </div>

      {/* Charts */}
      {(netWorth.allocation.length > 0 || netWorthSnapshots.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="life-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Asset Allocation</h3>
            {netWorth.allocation.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-10 text-center">Add assets to visualize allocation.</p>
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={netWorth.allocation}>
                    <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
                    <Tooltip
                      contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)', borderRadius: '8px', fontSize: '12px' }}
                      formatter={(v: unknown) => formatMoney(Number(v), currency)}
                    />
                    <Bar dataKey="value" name="Current Value" fill="var(--brand-primary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="life-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Net Worth History</h3>
            {netWorthSnapshots.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-10 text-center">Click "Save Snapshot" to begin tracking net worth over time.</p>
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={netWorthSnapshots.map((s) => ({ ...s, label: formatDate(s.date), nw: Number(s.netWorth) }))}>
                    <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
                    <Tooltip
                      contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)', borderRadius: '8px', fontSize: '12px' }}
                      formatter={(v: unknown) => formatMoney(Number(v), currency)}
                    />
                    <Area type="monotone" dataKey="nw" name="Net Worth" stroke="var(--accent-sage)" fill="var(--accent-sage)" fillOpacity={0.14} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Assets Table */}
      <div className="life-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">Assets & Holdings ({investments.length})</h3>
        </div>
        {investments.length === 0 ? (
          <EmptyState
            title="No investments or balance-sheet assets yet"
            description="Record stocks, mutual funds, crypto, fixed deposits, bank balances, or cash manually."
            action={
              <button type="button" onClick={openNewAsset} className="life-btn-primary text-xs">
                <Plus className="h-3.5 w-3.5" /> Add First Asset
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--surface-sunken)] text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-medium">Asset</th>
                  <th className="text-left px-4 py-2.5 font-medium">Class</th>
                  <th className="text-right px-4 py-2.5 font-medium">Cost Basis</th>
                  <th className="text-right px-4 py-2.5 font-medium">Current Value</th>
                  <th className="text-right px-4 py-2.5 font-medium">Unrealized G/L</th>
                  <th className="text-left px-4 py-2.5 font-medium">Last Updated</th>
                  <th className="text-right px-4 py-2.5 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {investments.map((r) => {
                  const gl = (Number(r.currentValue) || 0) - (Number(r.purchaseAmount) || 0);
                  return (
                    <tr key={r.id} className="hover:bg-[var(--surface-hover)]/50">
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        {r.name} {r.symbol && <span className="text-[var(--text-muted)] font-normal">({r.symbol})</span>}
                        {r.institution && <p className="text-[11px] font-normal text-[var(--text-muted)]">{r.institution}</p>}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {INVESTMENT_ASSET_TYPES.find((t) => t.id === r.assetType)?.label || r.assetType}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-[var(--text-secondary)]">
                        {formatMoney(r.purchaseAmount, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-medium text-[var(--text-primary)]">
                        {formatMoney(r.currentValue, currency)}
                      </td>
                      <td className={`px-4 py-3 text-right font-mono-num ${gl >= 0 ? 'text-[var(--accent-sage)]' : 'text-[var(--accent-rose)]'}`}>
                        {gl >= 0 ? '+' : ''}{formatMoney(gl, currency)}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-[var(--text-secondary)]">
                        {r.lastValuatedAt ? formatDate(r.lastValuatedAt) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button type="button" onClick={() => openEditAsset(r)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget({ kind: 'asset', id: r.id, name: r.name })} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--accent-rose)]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Liabilities Table */}
      <div className="life-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">Liabilities ({liabilities.length})</h3>
        </div>
        {liabilities.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] p-5">No liabilities recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {liabilities.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)]">{l.name}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{LIABILITY_TYPES.find((t) => t.id === l.liabilityType)?.label || l.liabilityType}</td>
                    <td className="px-4 py-3 font-mono-num text-[var(--text-secondary)]">{l.dueDate ? `Due ${formatDate(l.dueDate)}` : '—'}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-medium text-[var(--accent-rose)]">{formatMoney(l.amount, currency)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => openEditLiab(l)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => setDeleteTarget({ kind: 'liab', id: l.id, name: l.name })} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--accent-rose)]"><Trash2 className="h-3.5 w-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Asset Modal */}
      <ModalShell open={assetModal} onClose={() => setAssetModal(false)} title={editingAsset ? 'Edit Asset' : 'Add Investment / Asset'} maxWidth="lg">
        <form onSubmit={saveAsset} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Name</label>
              <input type="text" required value={aName} onChange={(e) => setAName(e.target.value)} placeholder="Nifty 50 Index Fund, HDFC Bank..." className="life-input w-full text-xs" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Symbol (optional)</label>
              <input type="text" value={aSymbol} onChange={(e) => setASymbol(e.target.value)} placeholder="NIFTY50" className="life-input w-full text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Asset Class</label>
              <select value={aType} onChange={(e) => setAType(e.target.value as InvestmentRow['assetType'])} className="life-input w-full text-xs">
                {INVESTMENT_ASSET_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Cost / Purchase Amount</label>
              <input type="number" step="0.01" min="0" value={aCost} onChange={(e) => setACost(e.target.value)} className="life-input w-full text-xs font-mono-num" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Current Manual Value</label>
              <input type="number" step="0.01" min="0" required value={aValue} onChange={(e) => setAValue(e.target.value)} className="life-input w-full text-xs font-mono-num" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Quantity</label>
              <input type="number" step="0.0001" min="0" value={aQty} onChange={(e) => setAQty(e.target.value)} className="life-input w-full text-xs font-mono-num" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Realized G/L</label>
              <input type="number" step="0.01" value={aRealized} onChange={(e) => setARealized(e.target.value)} className="life-input w-full text-xs font-mono-num" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Purchase Date</label>
              <DateInput value={aPurchaseDate} onChange={setAPurchaseDate} className="life-input w-full text-xs" />
            </div>
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Institution / Broker</label>
            <input type="text" value={aInstitution} onChange={(e) => setAInstitution(e.target.value)} placeholder="Zerodha, Groww, HDFC..." className="life-input w-full text-xs" />
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Notes</label>
            <textarea rows={2} value={aNotes} onChange={(e) => setANotes(e.target.value)} className="life-input w-full text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAssetModal(false)} className="life-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="life-btn-primary text-xs">{busy ? 'Saving...' : 'Save Asset'}</button>
          </div>
        </form>
      </ModalShell>

      {/* Liability Modal */}
      <ModalShell open={liabModal} onClose={() => setLiabModal(false)} title={editingLiab ? 'Edit Liability' : 'Add Liability'} maxWidth="md">
        <form onSubmit={saveLiab} className="space-y-4">
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Name</label>
            <input type="text" required value={lName} onChange={(e) => setLName(e.target.value)} className="life-input w-full text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Type</label>
              <select value={lType} onChange={(e) => setLType(e.target.value as LiabilityRow['liabilityType'])} className="life-input w-full text-xs">
                {LIABILITY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Amount ({currency})</label>
              <input type="number" step="0.01" min="0" required value={lAmount} onChange={(e) => setLAmount(e.target.value)} className="life-input w-full text-xs font-mono-num" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Interest Rate (%)</label>
              <input type="number" step="0.01" min="0" value={lRate} onChange={(e) => setLRate(e.target.value)} className="life-input w-full text-xs font-mono-num" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Due Date</label>
              <DateInput value={lDue} onChange={setLDue} className="life-input w-full text-xs" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLiabModal(false)} className="life-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="life-btn-primary text-xs">{busy ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.kind === 'asset' ? 'asset' : 'liability'}?`}
        description={`Remove "${deleteTarget?.name}" from your balance sheet?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
};
