import { useState, type ReactNode } from 'react';
import { Bug, Check, Download, LogOut, RefreshCw, RotateCcw, Trash2, type LucideIcon } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { BIBLE_VERSIONS, resolveBibleVersion } from '../../constants';
import { login, logout, useAuth } from '../../hooks/useAuth';
import { forceRefresh } from '../../lib/appUpdate';
import { MAX_DEVOTIONAL_URL_LENGTH } from '../../lib/devotionalSync';
import { getDiagnosticReport } from '../../lib/diagnostics';
import { exportJournalsAsMarkdown } from '../../lib/export';
import { useSyncStatus, type SyncStatus } from '../../lib/syncStatus';
import { cn } from '../../lib/utils';
import { addDevotional, deleteJournal, removeDevotional, resetPlan, updateSettings, useAppState } from '../../state/store';
import { askConfirm, showToast } from '../../state/ui';
import type { Style, Theme } from '../../types';
import { SidePanel } from '../SidePanel';

type Tab = 'general' | 'journals' | 'devotionals';

function syncLine(s: SyncStatus): string {
  switch (s.kind) {
    case 'idle': return 'Kept on this device';
    case 'offline': return 'Offline: changes are kept on this device';
    case 'syncing': return 'Syncing changes…';
    case 'synced': return `Synced at ${format(s.at, 'h:mm a')}`;
    case 'error': return s.message;
  }
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return <section><h3 className="display d-section mb-3">{label}</h3>{children}</section>;
}

interface SegmentsProps<T> {
  options: readonly (readonly [T, string])[];
  value: T;
  onPick: (id: T) => void;
}

/** One choice of a few, side by side. */
function Segments<T extends string>({ options, value, onPick }: SegmentsProps<T>) {
  return (
    <div className="flex gap-1 p-1.5 rounded-[var(--r-btn)] bg-[var(--bg-secondary)]">
      {options.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => { onPick(id); }}
          className={cn('flex-1 min-h-[44px] px-1 rounded-[var(--r-btn)] text-[15px] font-bold', value === id && 'bg-brand text-on-brand')}>
          {label}
        </button>
      ))}
    </div>
  );
}

const STYLES: [Style, string][] = [['blue', 'Full blue'], ['blackout', 'Blackout']];
const THEMES: [Theme, string][] = [['light', 'Light'], ['dark', 'Dark'], ['system', 'Automatic']];

/** A small picture of the style: `data-style` gives it that style's own colours and lettering. */
function StyleOption({ id, label }: { id: Style; label: string }) {
  const { settings } = useAppState();
  const picked = settings.style === id;
  const dark = document.documentElement.classList.contains('dark');
  return (
    <button type="button" aria-pressed={picked} onClick={() => { updateSettings({ style: id }); }}
      className={cn('p-2 pb-3 text-left rounded-[var(--r-card)] border-[3px]', picked ? 'border-accent' : 'border-[var(--border-color)]')}>
      <span aria-hidden="true" data-style={id} className={cn('block p-2.5 rounded-2xl bg-[var(--bg-primary)] border border-[var(--border-color)]', dark && 'dark')}>
        <span className="sf sf-hot rounded-[calc(var(--r-tile)*0.75)] h-[94px] flex items-center justify-center">
          <span className="display text-[calc(var(--d-num)*0.66)] leading-none text-[var(--s-num)]">24</span>
        </span>
        <span className="flex gap-2 mt-2">
          <span className="sf flex-1 h-9 rounded-[calc(var(--r-tile)*0.6)]" />
          <span className="w-9 h-9 rounded-[var(--r-round)] bg-[var(--brand)]" />
        </span>
      </span>
      <span className="flex justify-between items-center px-1.5 pt-2.5 text-[17px] font-bold">
        {label}
        {picked && <Check size={22} strokeWidth={3.4} className="text-accent" />}
      </span>
    </button>
  );
}

function ThemePicker() {
  const { settings } = useAppState();
  return (
    <Section label="Theme">
      <div className="grid grid-cols-2 gap-3 mb-3.5">{STYLES.map(([id, label]) => <StyleOption key={id} id={id} label={label} />)}</div>
      <Segments options={THEMES} value={settings.theme} onPick={(theme) => { updateSettings({ theme }); }} />
      <p className="text-[15px] font-medium text-[var(--text-secondary)] mt-2.5">Automatic follows your phone’s light and dark setting.</p>
    </Section>
  );
}

function RowButton({ label, Icon, danger, onClick }: { label: string; Icon: LucideIcon; danger?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn('field flex items-center justify-between gap-3 text-left font-bold', danger && 'text-[var(--danger)]')}>
      {label} <Icon size={20} className="shrink-0" />
    </button>
  );
}

function Account() {
  const auth = useAuth();
  if (auth.kind === 'signedIn') {
    return (
      <div className="field py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold truncate">{auth.user.displayName ?? 'Signed in'}</p>
          <p className="text-[15px] font-medium text-[var(--text-secondary)] truncate">{auth.user.email}</p>
        </div>
        <button onClick={() => { void logout(); }} aria-label="Sign out" title="Sign out" className="w-11 h-11 -mr-2 shrink-0 flex items-center justify-center"><LogOut size={20} /></button>
      </div>
    );
  }
  return (
    <div>
      <button onClick={() => { void login(); }} disabled={auth.kind === 'loading'} className="btn w-full">Sign in with Google</button>
      {/* Safari can block the sign-in popup. */}
      <button onClick={() => { void login(true); }} disabled={auth.kind === 'loading'} className="w-full min-h-[44px] text-[15px] font-semibold text-[var(--text-secondary)]">
        Sign-in not opening? Try another way
      </button>
    </div>
  );
}

async function copyDiagnostics() {
  const report = getDiagnosticReport();
  try {
    await navigator.clipboard.writeText(report);
    showToast('Diagnostic report copied — paste it to support');
  } catch {
    console.log(report);
    showToast('Could not copy automatically. The report is in the browser console.', 'error');
  }
}

function RefreshButton() {
  const [busy, setBusy] = useState(false);
  const refresh = () => {
    setBusy(true);
    forceRefresh().catch(() => {
      setBusy(false);
      showToast('Could not reach the app’s site. Check your connection and try again.', 'error');
    });
  };
  return (
    <div>
      <button type="button" onClick={refresh} disabled={busy} className="btn w-full">
        <RefreshCw size={20} className={cn(busy && 'animate-spin')} /> {busy ? 'Refreshing…' : 'Force app refresh'}
      </button>
      <p className="text-[15px] font-medium text-[var(--text-secondary)] mt-2 mb-4">Gets the newest version. Your reading progress and settings are kept.</p>
    </div>
  );
}

const askReset = () => {
  askConfirm({
    title: 'Reset Progress',
    message: 'This deletes your reading position, history and finished books on every device and restarts the plan today. Journals and devotionals are kept.',
    confirmLabel: 'Reset',
    onConfirm: () => { resetPlan(); showToast('Plan reset'); },
  });
};

function General() {
  const { settings } = useAppState();
  return (
    <div className="space-y-8">
      <ThemePicker />
      <Section label="Reading">
        <label className="block text-[16px] font-bold mb-1.5" htmlFor="bible-version">Bible version</label>
        <select id="bible-version" value={resolveBibleVersion(settings.bibleVersion)} onChange={(e) => { updateSettings({ bibleVersion: e.target.value }); }} className="field mb-4">
          {BIBLE_VERSIONS.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        <label className="block text-[16px] font-bold mb-1.5" htmlFor="start-date">Plan start date</label>
        <input
          id="start-date"
          type="date"
          value={settings.startDate && format(parseISO(settings.startDate), 'yyyy-MM-dd')}
          // Noon local time, so no timezone moves the day.
          onChange={(e) => { if (e.target.value) updateSettings({ startDate: new Date(`${e.target.value}T12:00:00`).toISOString() }); }}
          className="field"
        />
      </Section>
      <Section label="Account"><Account /></Section>
      <Section label="App">
        <div className="space-y-2.5">
          <RefreshButton />
          <RowButton label="Copy diagnostic report" Icon={Bug} onClick={() => { void copyDiagnostics(); }} />
          <RowButton label="Reset progress" Icon={RotateCcw} danger onClick={askReset} />
        </div>
      </Section>
    </div>
  );
}

const REMOVE = 'w-11 h-11 -mr-2 shrink-0 flex items-center justify-center text-[var(--danger)]';

/** Journaling was removed (Oct 2026); old entries stay here to read, export or delete. */
function Journals() {
  const { proverbJournals } = useAppState();
  const confirmDelete = (id: string) => {
    askConfirm({ title: 'Delete this entry?', message: 'It is deleted on every device.', confirmLabel: 'Delete', onConfirm: () => { deleteJournal(id); } });
  };
  return (
    <div className="space-y-3">
      <button onClick={() => { exportJournalsAsMarkdown(proverbJournals); }} className="btn w-full"><Download size={20} /> Download all</button>
      {[...proverbJournals].sort((a, b) => b.date.localeCompare(a.date)).map((j) => (
        <article key={j.id} className="sf p-5 pt-3">
          <div className="flex justify-between items-center mb-1">
            <p className="text-[16px] font-bold">Proverbs {j.chapter}, <span className="sf-mut">{format(parseISO(j.date), 'MMM d, yyyy')}</span></p>
            <button onClick={() => { confirmDelete(j.id); }} aria-label="Delete journal entry" className={REMOVE}><Trash2 size={18} /></button>
          </div>
          {j.verse && <p className="mb-3 font-serif text-[17px] sf-mut">“{j.verse}”</p>}
          <p className="text-[16px] font-medium leading-relaxed whitespace-pre-line">{j.content}</p>
        </article>
      ))}
    </div>
  );
}

const EMPTY = { name: '', description: '', url: '' };

function Devotionals() {
  const { customDevotionals } = useAppState();
  const [draft, setDraft] = useState(EMPTY);
  const add = () => {
    if (!draft.name || !draft.url) return;
    // Checked before writing: the rules reject a longer one, which would latch the sync badge red.
    if (draft.url.length > MAX_DEVOTIONAL_URL_LENGTH) {
      showToast(`That link is too long (${MAX_DEVOTIONAL_URL_LENGTH} characters at most).`, 'error');
      return;
    }
    addDevotional({ ...draft, id: crypto.randomUUID() });
    setDraft(EMPTY);
  };
  const field = (key: keyof typeof EMPTY, label: string, hint: string) => (
    <label className="block text-[15px] font-bold">
      {label}
      <input type="text" placeholder={hint} className="field mt-1 bg-[var(--bg-primary)]" value={draft[key]} onChange={(e) => { setDraft({ ...draft, [key]: e.target.value }); }} />
    </label>
  );
  return (
    <div className="space-y-8">
      <ul className="space-y-2.5">
        {customDevotionals.map((d) => (
          <li key={d.id} className="field py-3 flex justify-between items-center gap-3">
            <span className="min-w-0">
              <span className="block font-bold truncate">{d.name}</span>
              <span className="block text-[15px] font-medium text-[var(--text-secondary)]">{d.description}</span>
            </span>
            <button onClick={() => { removeDevotional(d.id); }} aria-label={`Remove ${d.name}`} className={REMOVE}><Trash2 size={18} /></button>
          </li>
        ))}
      </ul>
      <Section label="Add a devotional">
        <div className="sf p-5 space-y-3">
          {field('name', 'Name', 'My favorite daily')}
          {field('description', 'About', 'Author or description')}
          {field('url', 'Web address', 'https://…')}
          <p className="text-[14px] font-medium sf-mut">{'If the address changes each day, put {{date}}, {{YYYY}}, {{MM}} or {{DD}} where the date goes.'}</p>
          <button onClick={add} className="btn w-full">Add devotional</button>
        </div>
      </Section>
    </div>
  );
}

const TABS: [Tab, string][] = [['general', 'General'], ['journals', 'Journals'], ['devotionals', 'Devotionals']];

export default function SettingsModal() {
  const hasJournals = useAppState().proverbJournals.length > 0;
  const [picked, setTab] = useState<Tab>('general');
  const tab = picked === 'journals' && !hasJournals ? 'general' : picked;
  return (
    <SidePanel title="Settings" note={syncLine(useSyncStatus())}>
      <Segments options={TABS.filter(([id]) => id !== 'journals' || hasJournals)} value={tab} onPick={setTab} />
      <div className="mt-7">
        {tab === 'general' && <General />}
        {tab === 'journals' && <Journals />}
        {tab === 'devotionals' && <Devotionals />}
      </div>
    </SidePanel>
  );
}
