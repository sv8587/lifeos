import React, { useMemo, useRef, useState } from 'react';
import { Check, FileUp, Plus, Trash2, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { DateInput } from '../ui/DateTimeInputs';
import { useAppStore } from '../../store/useAppStore';
import { MEAL_META, WEEKDAYS, type MealType, type MessMenu, type MessMenuItem } from './utils';

interface DraftItem {
  weekday: number;
  mealType: MealType;
  dishName: string;
  servingInfo: string;
  alternatives: string[];
  confidence?: string;
}

interface Props {
  menus: MessMenu[];
  menuItems: MessMenuItem[];
  activeMenuId: string | null;
  onUpdated: () => Promise<void>;
}

const readFileAsBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export const MessMenuManager: React.FC<Props> = ({ menus, menuItems, activeMenuId, onUpdated }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [selectedMenuId, setSelectedMenuId] = useState<string | null>(activeMenuId ?? menus[0]?.id ?? null);
  const [selectedDay, setSelectedDay] = useState<number>(new Date().getDay());

  // Upload & review draft state
  const [extracting, setExtracting] = useState(false);
  const [importId, setImportId] = useState<string | null>(null);
  const [extractNote, setExtractNote] = useState<string | null>(null);
  const [draftItems, setDraftItems] = useState<DraftItem[] | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftStart, setDraftStart] = useState(getTodayIsoIst());
  const [draftEnd, setDraftEnd] = useState('');
  const [draftRecurring, setDraftRecurring] = useState(true);
  const [replaceActive, setReplaceActive] = useState(true);
  const [savingDraft, setSavingDraft] = useState(false);

  // Manual new menu state
  const [showNewMenu, setShowNewMenu] = useState(false);
  const [newMenuName, setNewMenuName] = useState('');
  const [newMenuStart, setNewMenuStart] = useState(getTodayIsoIst());
  const [newMenuEnd, setNewMenuEnd] = useState('');
  const [newMenuRecurring, setNewMenuRecurring] = useState(true);

  // Add dish to active selected menu
  const [dishMeal, setDishMeal] = useState<MealType>('lunch');
  const [dishName, setDishName] = useState('');
  const [dishServing, setDishServing] = useState('');
  const [dishAlts, setDishAlts] = useState('');

  // Inline edit dish
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDishName, setEditDishName] = useState('');
  const [editServing, setEditServing] = useState('');
  const [editAlts, setEditAlts] = useState('');

  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const currentMenuId = selectedMenuId && menus.some((m) => m.id === selectedMenuId) ? selectedMenuId : (activeMenuId ?? menus[0]?.id ?? null);
  const currentMenu = menus.find((m) => m.id === currentMenuId) ?? null;

  const dayItems = useMemo(() => {
    if (!currentMenuId) return [];
    return menuItems.filter((i) => i.menuId === currentMenuId && i.weekday === selectedDay);
  }, [menuItems, currentMenuId, selectedDay]);

  const handleFileUpload = async (file: File) => {
    setExtracting(true);
    setExtractNote(null);
    try {
      const ext = file.name.toLowerCase();
      let mimeType = file.type;
      if (!mimeType) {
        if (ext.endsWith('.csv')) mimeType = 'text/csv';
        else if (ext.endsWith('.txt')) mimeType = 'text/plain';
        else if (ext.endsWith('.xlsx')) mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        else if (ext.endsWith('.xls')) mimeType = 'application/vnd.ms-excel';
        else if (ext.endsWith('.pdf')) mimeType = 'application/pdf';
      }

      const isText = mimeType === 'text/csv' || mimeType === 'text/plain';
      const body = isText
        ? { fileName: file.name, mimeType, rawText: await file.text() }
        : { fileName: file.name, mimeType, base64Data: await readFileAsBase64(file) };

      const res = await authFetch('/api/nutrition/mess-menus/extract', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(data.error || 'Could not extract menu entries from that file.', 'error');
        return;
      }
      setImportId(data.importId || null);
      setExtractNote(data.notes || 'Review extracted dishes below and edit anything before confirming.');
      setDraftName(file.name.replace(/\.[^.]+$/, '') || 'Uploaded Mess Menu');
      setDraftItems(
        (data.items || []).map((it: DraftItem) => ({
          weekday: Math.max(0, Math.min(6, Number(it.weekday) || 1)),
          mealType: it.mealType || 'lunch',
          dishName: it.dishName || '',
          servingInfo: it.servingInfo || '',
          alternatives: Array.isArray(it.alternatives) ? it.alternatives : [],
          confidence: it.confidence,
        })),
      );
    } catch {
      pushToast('Upload failed. Check your connection and try again.', 'error');
    } finally {
      setExtracting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleExtractPaste = async () => {
    if (!pasteText.trim()) return;
    setExtracting(true);
    try {
      const res = await authFetch('/api/nutrition/mess-menus/extract', {
        method: 'POST',
        body: JSON.stringify({ fileName: 'pasted-menu.txt', mimeType: 'text/plain', rawText: pasteText }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(data.error || 'Could not parse pasted menu.', 'error');
        return;
      }
      setImportId(data.importId || null);
      setExtractNote(data.notes || 'Review extracted dishes before saving.');
      setDraftName('Pasted Mess Menu');
      setDraftItems(data.items || []);
      setPasteOpen(false);
      setPasteText('');
    } finally {
      setExtracting(false);
    }
  };

  const handleConfirmDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftItems || !draftName.trim()) return;
    setSavingDraft(true);
    try {
      const res = await authFetch('/api/nutrition/mess-menus', {
        method: 'POST',
        body: JSON.stringify({
          name: draftName.trim(),
          startDate: draftStart,
          endDate: draftEnd || null,
          isRecurringWeekly: draftRecurring,
          replaceActive,
          sourceImportId: importId,
          items: draftItems.filter((i) => i.dishName.trim()),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(data.error || 'Could not save mess menu.', 'error');
        return;
      }
      setDraftItems(null);
      setImportId(null);
      setExtractNote(null);
      setSelectedMenuId(data.menu?.id ?? null);
      await onUpdated();
      pushToast('Mess menu confirmed and saved.', 'success');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleCreateEmptyMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMenuName.trim()) return;
    const res = await authFetch('/api/nutrition/mess-menus', {
      method: 'POST',
      body: JSON.stringify({
        name: newMenuName.trim(),
        startDate: newMenuStart,
        endDate: newMenuEnd || null,
        isRecurringWeekly: newMenuRecurring,
        replaceActive: false,
        items: [],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setNewMenuName('');
      setShowNewMenu(false);
      setSelectedMenuId(data.menu?.id ?? null);
      await onUpdated();
      pushToast('New mess menu created. Add dishes below.', 'success');
    }
  };

  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMenuId || !dishName.trim()) return;
    const res = await authFetch(`/api/nutrition/mess-menus/${currentMenuId}/items`, {
      method: 'POST',
      body: JSON.stringify({
        weekday: selectedDay,
        mealType: dishMeal,
        dishName: dishName.trim(),
        servingInfo: dishServing.trim(),
        alternatives: dishAlts.split(',').map((a) => a.trim()).filter(Boolean),
      }),
    });
    if (res.ok) {
      setDishName('');
      setDishServing('');
      setDishAlts('');
      await onUpdated();
      pushToast('Dish added to menu.', 'success');
    }
  };

  const handleSaveEditDish = async (id: string) => {
    const res = await authFetch(`/api/nutrition/mess-menu-items/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        dishName: editDishName.trim(),
        servingInfo: editServing.trim(),
        alternatives: editAlts.split(',').map((a) => a.trim()).filter(Boolean),
      }),
    });
    if (res.ok) {
      setEditingId(null);
      await onUpdated();
      pushToast('Dish updated.', 'success');
    }
  };

  const handleToggleAvailable = async (item: MessMenuItem) => {
    const res = await authFetch(`/api/nutrition/mess-menu-items/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable: !item.isAvailable }),
    });
    if (res.ok) await onUpdated();
  };

  const handleDeleteDish = async (id: string) => {
    const res = await authFetch(`/api/nutrition/mess-menu-items/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await onUpdated();
      pushToast('Dish removed.', 'success');
    }
  };

  const handleMakeActive = async (menuId: string) => {
    const res = await authFetch(`/api/nutrition/mess-menus/${menuId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: true, makeExclusive: true }),
    });
    if (res.ok) {
      await onUpdated();
      pushToast('Active mess menu updated.', 'success');
    }
  };

  const handleDeleteMenu = async (menuId: string) => {
    const res = await authFetch(`/api/nutrition/mess-menus/${menuId}`, { method: 'DELETE' });
    if (res.ok) {
      setSelectedMenuId(null);
      await onUpdated();
      pushToast('Mess menu deleted.', 'success');
    }
  };

  return (
    <div className="space-y-4">
      {/* Upload & Import Toolbar */}
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Mess menu manager</h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              Upload your hostel menu (PDF, JPG, PNG, WebP, Excel, or CSV) or enter dishes manually. LifeOS extracts entries for your review and never invents dishes or assumes the same menu every week.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
              }}
            />
            <button
              type="button"
              disabled={extracting}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50"
            >
              <FileUp className="h-3.5 w-3.5" />
              {extracting ? 'Extracting...' : 'Upload menu file'}
            </button>
            <button
              type="button"
              onClick={() => setPasteOpen((p) => !p)}
              className="rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              Paste text
            </button>
            <button
              type="button"
              onClick={() => setShowNewMenu((s) => !s)}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <Plus className="h-3.5 w-3.5" />
              New manual menu
            </button>
          </div>
        </div>

        {pasteOpen && (
          <div className="space-y-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-3">
            <textarea
              rows={4}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Paste your mess menu schedule (e.g. Monday Breakfast: Poha, Milk...)"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPasteOpen(false)} className="px-3 py-1.5 text-xs text-stone-500">Cancel</button>
              <button type="button" disabled={extracting || !pasteText.trim()} onClick={handleExtractPaste} className="rounded-lg bg-brand px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50">
                {extracting ? 'Parsing...' : 'Extract dishes'}
              </button>
            </div>
          </div>
        )}

        {showNewMenu && (
          <form onSubmit={handleCreateEmptyMenu} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-3">
            <input required value={newMenuName} onChange={(e) => setNewMenuName(e.target.value)} placeholder="Menu name (e.g. Spring Block A)" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs" />
            <DateInput value={newMenuStart} onChange={setNewMenuStart} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-mono-num" />
            <DateInput value={newMenuEnd} onChange={setNewMenuEnd} placeholder="DD-MM-YYYY (end)" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-mono-num" />
            <button type="submit" className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white">Create</button>
            <label className="sm:col-span-5 inline-flex items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
              <input type="checkbox" checked={newMenuRecurring} onChange={(e) => setNewMenuRecurring(e.target.checked)} className="accent-brand" />
              Repeats weekly until end date
            </label>
          </form>
        )}

        {/* Confirmation table for AI-extracted menu */}
        {draftItems && (
          <form onSubmit={handleConfirmDraft} className="rounded-xl border border-brand/40 bg-brand/5 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-stone-900 dark:text-stone-100">Confirm extracted mess menu before saving</h3>
                {extractNote && <p className="mt-0.5 text-[11px] text-stone-600 dark:text-stone-400">{extractNote}</p>}
              </div>
              <button type="button" onClick={() => setDraftItems(null)} className="text-stone-400 hover:text-stone-700"><X className="h-4 w-4" /></button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input required value={draftName} onChange={(e) => setDraftName(e.target.value)} placeholder="Menu name" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs" />
              <DateInput value={draftStart} onChange={setDraftStart} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-mono-num" />
              <DateInput value={draftEnd} onChange={setDraftEnd} placeholder="DD-MM-YYYY (end)" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-mono-num" />
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-stone-700 dark:text-stone-300">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={draftRecurring} onChange={(e) => setDraftRecurring(e.target.checked)} className="accent-brand" />
                Weekly recurrence
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={replaceActive} onChange={(e) => setReplaceActive(e.target.checked)} className="accent-brand" />
                Replace currently active menu
              </label>
            </div>

            <div className="max-h-72 overflow-y-auto overflow-x-auto rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 text-stone-500">
                  <tr>
                    <th className="px-2 py-2">Day</th>
                    <th className="px-2 py-2">Meal</th>
                    <th className="px-2 py-2">Dish</th>
                    <th className="px-2 py-2">Serving</th>
                    <th className="px-2 py-2">Alternatives</th>
                    <th className="px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {draftItems.map((it, idx) => (
                    <tr key={idx}>
                      <td className="p-1.5">
                        <select value={it.weekday} onChange={(e) => setDraftItems((prev) => prev!.map((row, r) => (r === idx ? { ...row, weekday: Number(e.target.value) } : row)))} className="rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-1.5 py-1 text-[11px]">
                          {WEEKDAYS.map((w, wi) => <option key={w} value={wi}>{w.slice(0, 3)}</option>)}
                        </select>
                      </td>
                      <td className="p-1.5">
                        <select value={it.mealType} onChange={(e) => setDraftItems((prev) => prev!.map((row, r) => (r === idx ? { ...row, mealType: e.target.value as MealType } : row)))} className="rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-1.5 py-1 text-[11px]">
                          {MEAL_META.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                        </select>
                      </td>
                      <td className="p-1.5">
                        <input value={it.dishName} onChange={(e) => setDraftItems((prev) => prev!.map((row, r) => (r === idx ? { ...row, dishName: e.target.value } : row)))} className="w-full min-w-[130px] rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1 text-[11px]" />
                      </td>
                      <td className="p-1.5">
                        <input value={it.servingInfo} onChange={(e) => setDraftItems((prev) => prev!.map((row, r) => (r === idx ? { ...row, servingInfo: e.target.value } : row)))} className="w-24 rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1 text-[11px]" placeholder="optional" />
                      </td>
                      <td className="p-1.5">
                        <input value={it.alternatives.join(', ')} onChange={(e) => setDraftItems((prev) => prev!.map((row, r) => (r === idx ? { ...row, alternatives: e.target.value.split(',').map((a) => a.trim()).filter(Boolean) } : row)))} className="w-32 rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1 text-[11px]" placeholder="comma-sep" />
                      </td>
                      <td className="p-1.5">
                        <button type="button" onClick={() => setDraftItems((prev) => prev!.filter((_, r) => r !== idx))} className="text-stone-400 hover:text-red-500">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setDraftItems((prev) => [...(prev || []), { weekday: selectedDay, mealType: 'lunch', dishName: '', servingInfo: '', alternatives: [] }])}
                className="text-xs font-medium text-brand hover:underline"
              >
                + Add row
              </button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setDraftItems(null)} className="rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-1.5 text-xs">Cancel</button>
                <button type="submit" disabled={savingDraft || draftItems.length === 0} className="inline-flex items-center gap-1 rounded-lg bg-brand px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50">
                  <Check className="h-3.5 w-3.5" />
                  {savingDraft ? 'Saving...' : 'Confirm & save menu'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Saved Menus Selector */}
        {menus.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {menus.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMenuId(m.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                  currentMenuId === m.id
                    ? 'border-brand bg-brand/10 text-brand font-medium'
                    : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {m.name}
                {m.isActive ? ' · Active' : ''}
                <span className="ml-1.5 text-[10px] opacity-70 font-mono-num">
                  ({formatDate(m.startDate)}{m.endDate ? ` → ${formatDate(m.endDate)}` : m.isRecurringWeekly ? ' · weekly' : ''})
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Selected Menu Weekly Editor */}
      {!currentMenu ? (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center">
          <p className="text-sm font-medium text-stone-700 dark:text-stone-300">No mess menu saved yet</p>
          <p className="mt-1 text-xs text-stone-500">Upload a menu file or create a manual menu above to enable one-tap mess meal logging.</p>
        </div>
      ) : (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">{currentMenu.name}</h3>
              <p className="text-xs text-stone-500 font-mono-num">
                {formatDate(currentMenu.startDate)}{currentMenu.endDate ? ` to ${formatDate(currentMenu.endDate)}` : ''} · {currentMenu.isRecurringWeekly ? 'Repeats weekly' : 'One-time menu'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!currentMenu.isActive && (
                <button type="button" onClick={() => handleMakeActive(currentMenu.id)} className="rounded-lg border border-brand/40 px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand/10">
                  Set active
                </button>
              )}
              <button type="button" onClick={() => handleDeleteMenu(currentMenu.id)} className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-xs text-stone-500 hover:text-red-500">
                Delete menu
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 border-b border-stone-200 dark:border-stone-800 pb-3">
            {WEEKDAYS.map((day, i) => (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(i)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  selectedDay === i
                    ? 'bg-brand text-white'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                {day.slice(0, 3)}
              </button>
            ))}
          </div>

          {/* Add Dish */}
          <form onSubmit={handleAddDish} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <select value={dishMeal} onChange={(e) => setDishMeal(e.target.value as MealType)} className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs">
              {MEAL_META.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
            <input required value={dishName} onChange={(e) => setDishName(e.target.value)} placeholder={`Add dish for ${WEEKDAYS[selectedDay]}`} className="sm:col-span-4 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <input value={dishServing} onChange={(e) => setDishServing(e.target.value)} placeholder="Serving info (opt.)" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs" />
            <input value={dishAlts} onChange={(e) => setDishAlts(e.target.value)} placeholder="Alternatives (comma-sep)" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs" />
            <button type="submit" className="sm:col-span-2 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-3 py-2 text-xs font-medium">
              Add dish
            </button>
          </form>

          {/* Grouped by Meal */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {MEAL_META.map((meal) => {
              const items = dayItems.filter((i) => i.mealType === meal.key);
              return (
                <div key={meal.key} className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-stone-800 dark:text-stone-200">{meal.label}</p>
                  {items.length === 0 ? (
                    <p className="text-[11px] text-stone-400">No dishes listed for {WEEKDAYS[selectedDay]}.</p>
                  ) : (
                    <ul className="space-y-2 text-xs">
                      {items.map((item) => (
                        <li key={item.id} className="rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-2.5">
                          {editingId === item.id ? (
                            <div className="space-y-1.5">
                              <input value={editDishName} onChange={(e) => setEditDishName(e.target.value)} className="w-full rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1 text-xs" />
                              <div className="grid grid-cols-2 gap-1.5">
                                <input value={editServing} onChange={(e) => setEditServing(e.target.value)} placeholder="Serving" className="rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1 text-[11px]" />
                                <input value={editAlts} onChange={(e) => setEditAlts(e.target.value)} placeholder="Alternatives" className="rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1 text-[11px]" />
                              </div>
                              <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setEditingId(null)} className="text-[11px] text-stone-500">Cancel</button>
                                <button type="button" onClick={() => handleSaveEditDish(item.id)} className="rounded bg-brand px-2.5 py-0.5 text-[11px] font-medium text-white">Save</button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-2">
                              <div className={item.isAvailable ? '' : 'opacity-50 line-through'}>
                                <p className="font-medium text-stone-900 dark:text-stone-100">{item.dishName}</p>
                                {(item.servingInfo || (item.alternatives && item.alternatives.length > 0)) && (
                                  <p className="text-[11px] text-stone-500">
                                    {item.servingInfo ? item.servingInfo : ''}
                                    {item.servingInfo && item.alternatives?.length ? ' · ' : ''}
                                    {item.alternatives?.length ? `Alt: ${item.alternatives.join(', ')}` : ''}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button type="button" onClick={() => handleToggleAvailable(item)} className="text-[10px] text-stone-500 hover:text-stone-800 dark:hover:text-stone-200">
                                  {item.isAvailable ? 'Mark N/A' : 'Restore'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(item.id);
                                    setEditDishName(item.dishName);
                                    setEditServing(item.servingInfo || '');
                                    setEditAlts((item.alternatives || []).join(', '));
                                  }}
                                  className="text-[10px] text-brand hover:underline"
                                >
                                  Edit
                                </button>
                                <button type="button" onClick={() => handleDeleteDish(item.id)} className="text-stone-400 hover:text-red-500">
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
