import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, Gift, MessageSquare, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { useAppStore } from '../store/useAppStore';
import { ConfirmDialog, EmptyState, ModalShell, PageHeader, SectionHeader, StatDatum } from '../components/ui/LifePrimitives';
import { useSectionMotion } from '../components/ui/MotionPrimitives';
import { DateInput } from '../components/ui/DateTimeInputs';

interface Interaction {
  id: string;
  date: string;
  channel: 'call' | 'message' | 'in_person' | 'video' | 'email' | 'note';
  summary: string;
  followUp: string;
}

interface PersonContact {
  id: string;
  name: string;
  relationship: 'family' | 'friend' | 'mentor' | 'peer' | 'colleague' | 'acquaintance';
  birthday: string | null;
  importantDateLabel: string;
  importantDate: string | null;
  phone: string;
  email: string;
  location: string;
  cadenceDays: number | null;
  lastContactedDate: string | null;
  nextReminderDate: string | null;
  giftIdeas: string;
  notes: string;
  daysUntilBirthday: number | null;
  overdueFollowUp: boolean;
  interactions: Interaction[];
}

export const PeopleView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  useSectionMotion(containerRef);
  const pushToast = useAppStore((s) => s.pushToast);

  const [contacts, setContacts] = useState<PersonContact[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [relFilter, setRelFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PersonContact | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PersonContact | null>(null);

  const [intForm, setIntForm] = useState({
    date: getTodayIsoIst(),
    channel: 'call' as Interaction['channel'],
    summary: '',
    followUp: '',
  });

  const [form, setForm] = useState({
    name: '',
    relationship: 'friend' as PersonContact['relationship'],
    birthday: '',
    phone: '',
    email: '',
    location: '',
    cadenceDays: '',
    lastContactedDate: '',
    giftIdeas: '',
    notes: '',
  });

  const loadContacts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/life/people');
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { contacts: PersonContact[] };
      setContacts(data.contacts || []);
      setSelectedId((prev) => prev || data.contacts?.[0]?.id || null);
    } catch {
      pushToast('Could not load people.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  const active = contacts.find((c) => c.id === selectedId) || null;

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      relationship: 'friend',
      birthday: '',
      phone: '',
      email: '',
      location: '',
      cadenceDays: '14',
      lastContactedDate: '',
      giftIdeas: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (c: PersonContact) => {
    setEditing(c);
    setForm({
      name: c.name,
      relationship: c.relationship,
      birthday: c.birthday || '',
      phone: c.phone,
      email: c.email,
      location: c.location,
      cadenceDays: c.cadenceDays ? String(c.cadenceDays) : '',
      lastContactedDate: c.lastContactedDate || '',
      giftIdeas: c.giftIdeas,
      notes: c.notes,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const payload = {
      name: form.name.trim(),
      relationship: form.relationship,
      birthday: form.birthday || null,
      phone: form.phone,
      email: form.email,
      location: form.location,
      cadenceDays: form.cadenceDays ? Number(form.cadenceDays) : null,
      lastContactedDate: form.lastContactedDate || null,
      giftIdeas: form.giftIdeas,
      notes: form.notes,
    };
    const res = await authFetch(editing ? `/api/life/people/${editing.id}` : '/api/life/people', {
      method: editing ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setModalOpen(false);
      await loadContacts();
      pushToast(editing ? 'Contact updated.' : 'Contact added.', 'success');
    } else {
      pushToast('Failed to save contact.', 'error');
    }
  };

  const logInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !intForm.summary.trim()) return;
    const res = await authFetch(`/api/life/people/${active.id}/interactions`, {
      method: 'POST',
      body: JSON.stringify(intForm),
    });
    if (res.ok) {
      setIntForm({ date: getTodayIsoIst(), channel: 'call', summary: '', followUp: '' });
      await loadContacts();
      pushToast('Interaction logged.', 'success');
    }
  };

  const addCalendarReminder = async (c: PersonContact, kind: 'birthday' | 'checkin') => {
    const res = await authFetch(`/api/life/people/${c.id}/add-calendar-reminder`, {
      method: 'POST',
      body: JSON.stringify({ kind }),
    });
    if (res.ok) {
      pushToast(`${kind === 'birthday' ? 'Birthday' : 'Check-in'} added to Calendar.`, 'success');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await authFetch(`/api/life/people/${deleteTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setContacts((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      if (selectedId === deleteTarget.id) setSelectedId(null);
      pushToast('Contact removed.', 'success');
    }
    setDeleteTarget(null);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (relFilter !== 'all' && c.relationship !== relFilter) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.location.toLowerCase().includes(q);
    });
  }, [contacts, relFilter, search]);

  const birthdaysSoon = contacts.filter((c) => c.daysUntilBirthday !== null && c.daysUntilBirthday <= 30).length;
  const overdueCount = contacts.filter((c) => c.overdueFollowUp).length;

  return (
    <div ref={containerRef} className="space-y-6">
      <PageHeader
        eyebrow="Lifestyle"
        title="People"
        subtitle="Remember birthdays, check-in rhythms, gift ideas, and conversations with family, friends, and mentors."
        actions={
          <button type="button" onClick={openCreate} className="life-btn-primary">
            <Plus className="h-3.5 w-3.5" />
            Add person
          </button>
        }
      />

      <div className="surface-card rounded-xl p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatDatum label="Contacts" value={contacts.length} />
        <StatDatum label="Birthdays (30d)" value={birthdaysSoon} tone="lavender" />
        <StatDatum label="Check-ins due" value={overdueCount} tone={overdueCount > 0 ? 'amber' : 'sage'} />
        <StatDatum label="Interactions logged" value={contacts.reduce((a, c) => a + c.interactions.length, 0)} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search people..." className="life-input pl-8 !py-1.5 !text-xs w-48" />
        </div>
        <select value={relFilter} onChange={(e) => setRelFilter(e.target.value)} className="life-input !py-1.5 !text-xs w-36">
          <option value="all">All circles</option>
          <option value="family">Family</option>
          <option value="friend">Friends</option>
          <option value="mentor">Mentors</option>
          <option value="peer">Peers</option>
          <option value="colleague">Colleagues</option>
          <option value="acquaintance">Acquaintances</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 surface-card rounded-xl p-3 space-y-1.5 max-h-[620px] overflow-y-auto">
          {loading ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">Loading contacts...</p>
          ) : filtered.length === 0 ? (
            <EmptyState icon={Users} title="No contacts yet" description="Add people you want to stay close with and track check-ins." action={<button type="button" onClick={openCreate} className="life-btn-secondary">Add first person</button>} />
          ) : (
            filtered.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-left rounded-lg p-3 border transition-colors ${
                  c.id === selectedId
                    ? 'bg-[var(--surface-sunken)] border-[var(--border-strong)]'
                    : 'border-transparent hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[var(--text-primary)] truncate">{c.name}</span>
                  <span className="text-[10px] capitalize text-[var(--text-muted)]">{c.relationship}</span>
                </div>
                <div className="flex items-center justify-between gap-2 mt-1 text-[11px]">
                  <span className={c.overdueFollowUp ? 'text-[var(--accent-amber)]' : 'text-[var(--text-muted)]'}>
                    {c.overdueFollowUp ? 'Check-in due' : c.lastContactedDate ? `Last: ${formatDate(c.lastContactedDate)}` : 'No logs yet'}
                  </span>
                  {c.daysUntilBirthday !== null && c.daysUntilBirthday <= 30 && (
                    <span className="text-brand font-mono-num">Bday {c.daysUntilBirthday === 0 ? 'today' : `in ${c.daysUntilBirthday}d`}</span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-8 surface-card rounded-xl p-5">
          {!active ? (
            <EmptyState icon={Users} title="Select a contact" description="View details, gift ideas, and log conversations." />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">{active.name}</h2>
                  <p className="text-xs text-[var(--text-secondary)] capitalize">
                    {active.relationship}
                    {active.location ? ` · ${active.location}` : ''}
                    {active.birthday ? ` · Birthday ${formatDate(active.birthday)}` : ''}
                  </p>
                  {active.cadenceDays && (
                    <p className="text-[11px] text-[var(--text-muted)] mt-1 font-mono-num">
                      Check-in rhythm: every {active.cadenceDays} days
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => void addCalendarReminder(active, 'checkin')} className="life-btn-secondary !py-1.5">
                    <CalendarPlus className="h-3.5 w-3.5" /> Remind check-in
                  </button>
                  {active.birthday && (
                    <button type="button" onClick={() => void addCalendarReminder(active, 'birthday')} className="life-btn-secondary !py-1.5">
                      <Gift className="h-3.5 w-3.5" /> Birthday event
                    </button>
                  )}
                  <button type="button" onClick={() => openEdit(active)} className="life-btn-secondary !px-2.5 !py-1.5">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => setDeleteTarget(active)} className="life-btn-secondary !px-2.5 !py-1.5 text-[var(--accent-rose)]">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {(active.giftIdeas || active.notes || active.phone || active.email) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {active.giftIdeas && (
                    <div className="rounded-lg bg-[var(--surface-sunken)] p-3">
                      <p className="text-[11px] text-[var(--text-muted)] mb-1">Gift ideas</p>
                      <p className="text-[var(--text-primary)]">{active.giftIdeas}</p>
                    </div>
                  )}
                  {active.notes && (
                    <div className="rounded-lg bg-[var(--surface-sunken)] p-3">
                      <p className="text-[11px] text-[var(--text-muted)] mb-1">Notes</p>
                      <p className="text-[var(--text-primary)]">{active.notes}</p>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
                <SectionHeader title="Log interaction" />
                <form onSubmit={(e) => void logInteraction(e)} className="space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <DateInput value={intForm.date} onChange={(v) => setIntForm({ ...intForm, date: v })} />
                    <select value={intForm.channel} onChange={(e) => setIntForm({ ...intForm, channel: e.target.value as Interaction['channel'] })} className="life-input !py-1.5 !text-xs">
                      <option value="call">Call</option>
                      <option value="message">Message</option>
                      <option value="in_person">In person</option>
                      <option value="video">Video</option>
                      <option value="email">Email</option>
                      <option value="note">Note</option>
                    </select>
                    <button type="submit" className="life-btn-primary !py-1.5 col-span-2 sm:col-span-1">Log</button>
                  </div>
                  <input
                    required
                    value={intForm.summary}
                    onChange={(e) => setIntForm({ ...intForm, summary: e.target.value })}
                    placeholder="What did you talk about?"
                    className="life-input !py-1.5 !text-xs"
                  />
                </form>

                <div className="space-y-2 max-h-60 overflow-y-auto pt-2">
                  {active.interactions.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] text-center py-4">No interactions logged yet.</p>
                  ) : (
                    active.interactions.map((i) => (
                      <div key={i.id} className="rounded-lg bg-[var(--surface-sunken)] p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-mono-num">
                          <span className="inline-flex items-center gap-1 capitalize"><MessageSquare className="h-3 w-3" /> {i.channel.replace('_', ' ')}</span>
                          <span>{formatDate(i.date)}</span>
                        </div>
                        <p className="text-[var(--text-primary)]">{i.summary}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <ModalShell open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit contact' : 'Add person'} maxWidth="lg">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Name *</span>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="life-input" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Relationship</span>
              <select value={form.relationship} onChange={(e) => setForm({ ...form, relationship: e.target.value as PersonContact['relationship'] })} className="life-input">
                <option value="family">Family</option>
                <option value="friend">Friend</option>
                <option value="mentor">Mentor</option>
                <option value="peer">Peer</option>
                <option value="colleague">Colleague</option>
                <option value="acquaintance">Acquaintance</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Birthday</span>
              <DateInput value={form.birthday} onChange={(v) => setForm({ ...form, birthday: v })} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Check-in every (days)</span>
              <input type="number" min="1" max="365" value={form.cadenceDays} onChange={(e) => setForm({ ...form, cadenceDays: e.target.value })} className="life-input font-mono-num" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Location</span>
              <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="life-input" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Phone</span>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="life-input" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Email</span>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="life-input" />
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Gift ideas</span>
            <textarea rows={2} value={form.giftIdeas} onChange={(e) => setForm({ ...form, giftIdeas: e.target.value })} className="life-input w-full" />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Notes</span>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="life-input w-full" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="life-btn-secondary">Cancel</button>
            <button type="submit" className="life-btn-primary">Save</button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove contact?"
        description={`"${deleteTarget?.name || ''}" and their interaction history will be deleted.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
