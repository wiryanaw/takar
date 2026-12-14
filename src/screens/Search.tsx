import { useMemo, useState } from 'react';
import { IconClock, IconSearch, IconX } from '@tabler/icons-react';
import { useStore, sortEntries, type Entry } from '../lib/store';
import { useRouter } from '../lib/router';
import { TODAY, fmtDayRow, fmtFull, monthKey, monthName } from '../lib/date';
import { fmtW, toUnit } from '../lib/format';
import { Chip, Icon3D, ListRow, SearchField, type Icon3DName } from '../components/ui';

type Filter = 'all' | 'entries' | 'notes' | 'settings';
interface SettingHit { title: string; subtitle: string; icon: Icon3DName; value?: string; to: string; keywords: string }

export function Search() {
  const { state, set } = useStore();
  const { go, back } = useRouter();
  const unit = state.settings.unit;
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const query = q.trim().toLowerCase();

  const settings: SettingHit[] = useMemo(() => [
    { title: 'Daily reminder', subtitle: 'Remind me if I log late', icon: 'bell', value: state.settings.reminderOn ? state.settings.reminderTime : 'Off', to: '/profile', keywords: 'reminder notification nudge late morning' },
    { title: 'Reminder days', subtitle: 'Which days to nudge you', icon: 'clock', to: '/profile', keywords: 'days week reminder' },
    { title: 'Goal', subtitle: 'Target weight and pace', icon: 'target', value: state.goal && state.goal.type !== 'track' ? fmtW(state.goal.targetKg, unit) : undefined, to: '/goal', keywords: 'goal target pace plan' },
    { title: 'Weight unit', subtitle: 'Kilograms or pounds', icon: 'scale', value: unit, to: '/profile', keywords: 'unit kg lb pounds kilograms' },
    { title: 'Hide daily changes', subtitle: 'Show the trend first, not daily jumps', icon: 'info', to: '/profile', keywords: 'calm hide daily changes' },
    { title: 'Edit profile', subtitle: 'Name, birth date and height', icon: 'profile', to: '/profile/edit', keywords: 'profile name height birth email' },
    { title: 'Privacy policy', subtitle: 'Your data stays yours', icon: 'privacy', to: '/profile/privacy', keywords: 'privacy data policy' },
    { title: 'Help & FAQ', subtitle: 'Answers to common questions', icon: 'help', to: '/profile/help', keywords: 'help faq support questions' },
    { title: 'Export as CSV', subtitle: 'Download every entry', icon: 'note', to: '/history', keywords: 'export csv download backup' },
  ], [state.settings, state.goal, unit]);

  const sorted = useMemo(() => sortEntries(state.entries).reverse(), [state.entries]);

  const results = useMemo(() => {
    if (!query) return { entries: [] as Entry[], notes: new Set<string>(), settings: [] as SettingHit[] };
    let entries: Entry[];
    const thisMonth = sorted.filter((e) => monthKey(e.date) === monthKey(TODAY));
    if (/^(entries )?with notes$|^notes?$/.test(query)) entries = sorted.filter((e) => e.note);
    else if (/^mornings?( only)?$/.test(query)) entries = sorted.filter((e) => e.time < '10:00');
    else if (/lowest this month/.test(query)) entries = thisMonth.length ? [thisMonth.reduce((a, b) => (b.kg < a.kg ? b : a))] : [];
    else if (/highest|heaviest/.test(query)) entries = sorted.length ? [sorted.reduce((a, b) => (b.kg > a.kg ? b : a))] : [];
    else if (/lowest|lightest/.test(query)) entries = sorted.length ? [sorted.reduce((a, b) => (b.kg < a.kg ? b : a))] : [];
    else {
      entries = sorted.filter((e) => {
        const hay = [e.note ?? '', fmtFull(e.date), fmtDayRow(e.date), monthName(e.date), e.tag ?? ''].join(' ').toLowerCase();
        return hay.includes(query) || toUnit(e.kg, unit).toFixed(1).startsWith(query.replace(',', '.'));
      });
    }
    const notes = new Set(entries.filter((e) => e.note?.toLowerCase().includes(query) || /note/.test(query)).map((e) => e.id));
    const hits = settings.filter((s) => `${s.title} ${s.subtitle} ${s.keywords}`.toLowerCase().includes(query));
    return { entries, notes, settings: hits };
  }, [query, sorted, settings, unit]);

  const remember = (term: string) => {
    const t = term.trim();
    if (!t) return;
    set((s) => ({ ...s, recentSearches: [t, ...s.recentSearches.filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, 6) }));
  };
  const run = (term: string) => { setQ(term); setFilter('all'); remember(term); };
  const open = (to: string) => { remember(q); go(to); };

  const showEntries = filter === 'all' || filter === 'entries' || filter === 'notes';
  const entryList = filter === 'notes' ? results.entries.filter((e) => results.notes.has(e.id) || e.note) : results.entries;
  const showSettings = filter === 'all' || filter === 'settings';
  const count = (showEntries ? entryList.length : 0) + (showSettings ? results.settings.length : 0);

  return (
    <main className="screen search-screen">
      <div className="pad search-bar">
        <SearchField value={q} onChange={setQ} placeholder="Search entries, notes, settings" autoFocus onSubmit={() => remember(q)} />
        <button type="button" className="link t-body" onClick={() => back('/today')}>Cancel</button>
      </div>

      {!query ? (
        <div className="pad stack gap-28 search-idle">
          {state.recentSearches.length > 0 && (
            <section>
              <div className="section-header">
                <h2 className="t-heading">Recent</h2>
                <button type="button" className="link t-label" onClick={() => set((s) => ({ ...s, recentSearches: [] }))}>Clear</button>
              </div>
              <div className="list">
                {state.recentSearches.map((r) => (
                  <div key={r} className="recent-row">
                    <button type="button" className="recent-row__main" onClick={() => run(r)}>
                      <IconClock size={20} stroke={1.75} className="c-secondary" aria-hidden />
                      <span className="t-body">{r}</span>
                    </button>
                    <button type="button" className="recent-row__x" aria-label={`Remove ${r}`} onClick={() => set((s) => ({ ...s, recentSearches: s.recentSearches.filter((x) => x !== r) }))}>
                      <IconX size={16} stroke={2} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
          <section className="stack gap-12">
            <h2 className="t-heading">Jump to</h2>
            <div className="chips">
              <Chip onClick={() => run('Entries with notes')}>Entries with notes</Chip>
              <Chip onClick={() => run('Lowest this month')}>Lowest this month</Chip>
              <Chip onClick={() => run('Mornings only')}>Mornings only</Chip>
              <Chip onClick={() => go('/history/body')}>Body stats</Chip>
              <Chip onClick={() => go('/profile')}>Reminder settings</Chip>
            </div>
            <p className="row gap-8 t-label c-tertiary search-hint"><IconSearch size={16} stroke={2} aria-hidden />Try a weight, a date or words from a note</p>
          </section>
        </div>
      ) : (
        <>
          <div className="pad">
            <div className="chips" role="group" aria-label="Filter results">
              {(['all', 'entries', 'notes', 'settings'] as Filter[]).map((f) => (
                <Chip key={f} selected={filter === f} onClick={() => setFilter(f)}>{f[0].toUpperCase() + f.slice(1)}</Chip>
              ))}
            </div>
          </div>
          {count === 0 ? (
            <div className="pad stack center gap-6 empty-state">
              <Icon3D name="info" size="xl" />
              <p className="t-heading" style={{ marginTop: 12 }}>No results for “{q.trim()}”</p>
              <p className="t-body c-secondary">Try a weight like 72.4, a month or a word from a note.</p>
            </div>
          ) : (
            <div className="pad stack gap-24 search-results">
              {showEntries && entryList.length > 0 && (
                <section>
                  <h2 className="t-heading">{filter === 'notes' ? 'Notes' : 'Entries'} · {entryList.length}</h2>
                  <div className="list">
                    {entryList.slice(0, 30).map((e) => (
                      <ListRow
                        key={e.id} onClick={() => open(`/entry/${e.id}`)} leading={<Icon3D name={e.note ? 'note' : 'scale'} size="l" />}
                        title={fmtDayRow(e.date)} subtitle={e.note ? `“${e.note}”` : `${e.time} · ${e.tag ?? 'Morning'}`} value={fmtW(e.kg, unit)}
                      />
                    ))}
                  </div>
                </section>
              )}
              {showSettings && results.settings.length > 0 && (
                <section>
                  <h2 className="t-heading">Settings · {results.settings.length}</h2>
                  <div className="list">
                    {results.settings.map((s) => (
                      <ListRow key={s.title} onClick={() => open(s.to)} leading={<Icon3D name={s.icon} size="l" />} title={s.title} subtitle={s.subtitle} value={s.value} />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}
