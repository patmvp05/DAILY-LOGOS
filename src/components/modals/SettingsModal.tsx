import { useState, type ReactNode } from 'react';
import { Bug, BookText, Calendar, ChevronDown, Download, LogIn, LogOut, Monitor, Moon, RotateCcw, Sun, Trash2, Type, User as UserIcon, type LucideIcon } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { BIBLE_VERSIONS, resolveBibleVersion } from '../../constants';
import { login, logout, useAuth } from '../../hooks/useAuth';
import { MAX_DEVOTIONAL_URL_LENGTH } from '../../lib/devotionalSync';
import { getDiagnosticReport } from '../../lib/diagnostics';
import { exportJournalsAsMarkdown } from '../../lib/export';
import { useSyncStatus, type SyncStatus } from '../../lib/syncStatus';
import { cn } from '../../lib/utils';
import { addDevotional, deleteJournal, removeDevotional, resetPlan, updateSettings, useAppState } from '../../state/store';
import { askConfirm, showToast } from '../../state/ui';
import type { Theme, Typography } from '../../types';
import { SidePanel } from '../SidePanel';

type Tab = 'general' | 'journals' | 'devotionals';

const LABEL = 'text-[10px] uppercase font-black tracking-[0.12em] text-[var(--audible-text-secondary)] block mb-3';
const FIELD = 'flex items-center gap-3 p-4 border border-[var(--audible-border)] rounded-xl bg-white dark:bg-[#1A1A1A] text-[var(--audible-text-primary)]';
const INPUT = 'w-full p-4 bg-white dark:bg-[#1A1A1A] border border-[var(--audible-border)] rounded-xl outline-none text-sm font-bold text-[var(--audible-text-primary)] focus:border-brand transition-all';
const ROW = 'w-full p-5 flex items-center justify-between border rounded-xl transition-colors font-black uppercase text-[10px] tracking-[0.12em]';

function syncLine(s: SyncStatus): string {
  switch (s.kind) {
    case 'idle': return 'Settings';
    case 'offline': return 'Offline: changes are kept on this device';
    case 'syncing': return 'Syncing changes…';
    case 'synced': return `Cloud synced at ${format(s.at, 'h:mm:ss a')}`;
    case 'error': return s.message;
  }
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return <div><span className={LABEL}>{label}</span>{children}</div>;
}

interface Choice<T> { id: T; name: string; sub?: string; Icon: LucideIcon }

function Choices<T extends string>({ options, value, onPick }: { options: Choice<T>[]; value: T; onPick: (id: T) => void }) {
  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map(({ id, name, sub, Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => { onPick(id); }}
          className={cn('flex flex-col items-start gap-1 p-4 border rounded-[16px] transition-all text-left',
            value === id ? 'border-brand bg-brand/[0.03] text-brand shadow-sm' : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--text-primary)]')}
        >
          <span className="flex items-center gap-2 text-[13px] font-bold"><Icon size={14} />{name}</span>
          {sub && <span className="text-[10px] uppercase tracking-widest opacity-70">{sub}</span>}
        </button>
      ))}
    </div>
  );
}

const THEMES: Choice<Theme>[] = [
  { id: 'light', name: 'Light', Icon: Sun },
  { id: 'dark', name: 'Dark', Icon: Moon },
  { id: 'system', name: 'System', Icon: Monitor },
];
const TYPOGRAPHY: Choice<Typography>[] = [
  { id: 'default', name: 'Original', sub: 'Inter', Icon: Type },
  { id: 'editorial', name: 'Editorial', sub: 'Serif + Montserrat', Icon: Type },
];

function Account() {
  const auth = useAuth();
  if (auth.kind === 'signedIn') {
    return (
      <div className="p-4 rounded-xl flex items-center justify-between gap-3 border border-[var(--audible-border)] shadow-sm">
        <UserIcon size={20} className="text-brand shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-black uppercase truncate">{auth.user.displayName ?? 'Signed in'}</p>
          <p className="text-[10px] text-[var(--audible-text-secondary)] font-bold truncate">{auth.user.email}</p>
        </div>
        <button onClick={() => { void logout(); }} aria-label="Sign out" className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-full shrink-0">
          <LogOut size={18} />
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <button onClick={() => { void login(); }} disabled={auth.kind === 'loading'} className="w-full p-4 bg-brand text-white rounded-xl flex items-center justify-center gap-3 font-black uppercase tracking-[0.2em] text-[10px] shadow-lg shadow-brand/20 disabled:opacity-50">
        <LogIn size={16} /> Sign In with Google
      </button>
      {/* Safari can block the sign-in popup. */}
      <button onClick={() => { void login(true); }} disabled={auth.kind === 'loading'} className="w-full p-2 text-[var(--audible-text-secondary)] font-bold uppercase text-[8px] tracking-[0.12em] hover:text-brand">
        Safari User? Click here to try Redirect Login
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

const confirmReset = () => {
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
    <div className="space-y-10 pb-12">
      <Section label="Cloud Sync"><Account /></Section>
      <Section label="App Theme"><Choices options={THEMES} value={settings.theme} onPick={(theme) => { updateSettings({ theme }); }} /></Section>
      <Section label="Plan Start Date">
        <label className={FIELD}>
          <Calendar size={20} className="text-zinc-400 dark:text-zinc-600 shrink-0" />
          <input
            type="date"
            value={settings.startDate && format(parseISO(settings.startDate), 'yyyy-MM-dd')}
            // Noon local time, so no timezone moves the day.
            onChange={(e) => { if (e.target.value) updateSettings({ startDate: new Date(`${e.target.value}T12:00:00`).toISOString() }); }}
            className="bg-transparent border-none outline-none font-bold flex-1 text-sm appearance-none"
          />
        </label>
      </Section>
      <Section label="Bible Version">
        <label className={FIELD}>
          <BookText size={20} className="text-zinc-400 dark:text-zinc-600 shrink-0" />
          <select value={resolveBibleVersion(settings.bibleVersion)} onChange={(e) => { updateSettings({ bibleVersion: e.target.value }); }} className="bg-transparent border-none outline-none font-bold flex-1 text-sm appearance-none cursor-pointer">
            {BIBLE_VERSIONS.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <ChevronDown size={16} className="text-zinc-400 dark:text-zinc-600 shrink-0 pointer-events-none" />
        </label>
      </Section>
      <Section label="Typography"><Choices options={TYPOGRAPHY} value={settings.typography} onPick={(typography) => { updateSettings({ typography }); }} /></Section>
      <Section label="Management">
        <div className="space-y-3">
          <button onClick={() => { void copyDiagnostics(); }} className={cn(ROW, 'border-[var(--audible-border)] hover:bg-zinc-50 dark:hover:bg-white/5')}>
            Copy Diagnostic Report <Bug size={18} />
          </button>
          <button onClick={confirmReset} className={cn(ROW, 'border-red-100 dark:border-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/10')}>
            Reset Progress <RotateCcw size={18} />
          </button>
        </div>
      </Section>
    </div>
  );
}

/** Journaling was removed (Oct 2026); old entries stay here to read, export or delete. */
function Journals() {
  const { proverbJournals } = useAppState();
  const confirmDelete = (id: string) => {
    askConfirm({ title: 'Delete this entry?', message: 'It is deleted on every device.', confirmLabel: 'Delete', onConfirm: () => { deleteJournal(id); } });
  };
  return (
    <div className="space-y-6 pb-12">
      <button onClick={() => { exportJournalsAsMarkdown(proverbJournals); }} className="w-full p-6 bg-brand text-white rounded-xl flex items-center justify-between shadow-xl shadow-brand/20">
        <span className="text-lg font-black uppercase tracking-tight">Download Markdown</span>
        <Download size={24} />
      </button>
      {[...proverbJournals].sort((a, b) => b.date.localeCompare(a.date)).map((j) => (
        <div key={j.id} className="p-6 bg-[var(--audible-card)] border border-[var(--audible-border)] rounded-2xl group shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <p className="text-[10px] font-black uppercase tracking-[0.12em] text-brand">
              Proverbs {j.chapter} · <span className="text-[var(--audible-text-secondary)]">{format(parseISO(j.date), 'MMM dd, yyyy')}</span>
            </p>
            <button onClick={() => { confirmDelete(j.id); }} aria-label="Delete journal entry" className="p-2 opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 transition-opacity text-red-500">
              <Trash2 size={16} />
            </button>
          </div>
          {j.verse && <p className="mb-4 pl-3 border-l-2 border-brand/30 italic text-sm text-[var(--audible-text-secondary)] font-serif">"{j.verse}"</p>}
          <p className="text-sm font-medium leading-relaxed whitespace-pre-line">{j.content}</p>
        </div>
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
  const field = (key: keyof typeof EMPTY, placeholder: string) => (
    <input type="text" placeholder={placeholder} className={INPUT} value={draft[key]} onChange={(e) => { setDraft({ ...draft, [key]: e.target.value }); }} />
  );
  return (
    <div className="space-y-10 pb-12">
      <div className="p-6 space-y-4 bg-[var(--audible-card)] border border-[var(--audible-border)] rounded-2xl shadow-sm">
        <p className="text-[10px] font-black uppercase tracking-[0.12em] text-brand">Add New Devotional</p>
        {field('name', 'Name (e.g. My Favorite Daily)')}
        {field('description', 'Author/Description')}
        {field('url', 'URL (Use {{date}} for dynamic dates)')}
        <p className="text-[9px] text-zinc-400 dark:text-zinc-500 font-bold uppercase tracking-[0.12em] px-2 italic">{'Tokens: {{date}}, {{YYYY}}, {{MM}}, {{DD}}'}</p>
        <button onClick={add} className="w-full py-4 text-[11px] font-bold tracking-wide bg-[var(--text-primary)] text-[var(--bg-primary)] rounded-[16px] shadow-sm hover:opacity-90 active:scale-95">Add to Collection</button>
      </div>
      <div className="space-y-4">
        {customDevotionals.map((d) => (
          <div key={d.id} className="p-5 border border-[var(--audible-border)] rounded-2xl flex justify-between items-center group">
            <div className="min-w-0">
              <h4 className="text-sm font-black uppercase truncate">{d.name}</h4>
              <p className="text-[10px] text-[var(--audible-text-secondary)] font-bold uppercase tracking-[0.12em]">{d.description}</p>
            </div>
            <button onClick={() => { removeDevotional(d.id); }} aria-label={`Remove ${d.name}`} className="text-red-500 opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 transition-opacity p-2 rounded-full">
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SettingsModal() {
  const journals = useAppState().proverbJournals.length;
  const [picked, setTab] = useState<Tab>('general');
  const tab = picked === 'journals' && !journals ? 'general' : picked;
  const tabs = ([['general', 'General'], ['journals', `Journals (${journals})`], ['devotionals', 'Devotions']] as const)
    .filter(([id]) => id !== 'journals' || journals > 0);
  const sync = useSyncStatus();
  return (
    <SidePanel eyebrow={syncLine(sync)} title="Configuration">
      <div className="flex p-1 rounded-lg mb-10 bg-[var(--bg-secondary)] border border-[var(--border-color)]">
        {tabs.map(([id, label]) => (
          <button key={id} onClick={() => { setTab(id); }} className={cn('flex-1 py-3 text-[11px] font-bold uppercase tracking-widest rounded-md transition-all', tab === id ? 'bg-[var(--bg-primary)] shadow-sm text-brand' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'general' && <General />}
      {tab === 'journals' && <Journals />}
      {tab === 'devotionals' && <Devotionals />}
    </SidePanel>
  );
}
