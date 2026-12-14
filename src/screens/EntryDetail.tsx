import { useMemo, useState } from 'react';
import { IconDots, IconPencil, IconTrash } from '@tabler/icons-react';
import { useStore, trendSeries, trendAt } from '../lib/store';
import { useRouter } from '../lib/router';
import { useActions } from '../lib/actions';
import { fmtDayRow, fmtShort } from '../lib/date';
import { fmtW, splitW, toUnit } from '../lib/format';
import { Button, Icon3D, IconButton, ListRow, NavBar, WeightValue } from '../components/ui';
import { TrendPill } from '../components/cards';
import { Dialog, Sheet, SheetHeader, toast } from '../components/overlays';

export function EntryDetail({ id }: { id: string }) {
  const { state, set } = useStore();
  const { back } = useRouter();
  const { logWeight } = useActions();
  const unit = state.settings.unit;
  const entry = state.entries.find((e) => e.id === id);
  const series = useMemo(() => trendSeries(state.entries), [state.entries]);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);

  if (!entry) {
    return (
      <main className="screen">
        <NavBar title="Entry" onBack={() => back('/history')} />
        <div className="pad stack center gap-6 empty-state">
          <Icon3D name="info" size="xl" />
          <p className="t-heading" style={{ marginTop: 12 }}>This entry is gone</p>
          <p className="t-body c-secondary">It may have been deleted. Your trend has already updated.</p>
        </div>
      </main>
    );
  }

  const [whole, rest] = splitW(entry.kg, unit);
  const trend = trendAt(series, entry.date) ?? entry.kg;
  const diff = entry.kg - trend;
  const diffText = Math.abs(diff) < 0.05 ? 'Right on your trend' : `${toUnit(Math.abs(diff), unit).toFixed(1)} ${unit} ${diff < 0 ? 'below' : 'above'} your trend`;

  const remove = () => {
    const snapshot = state.entries;
    setConfirm(false);
    set((s) => ({ ...s, entries: s.entries.filter((e) => e.id !== entry.id) }));
    back('/history');
    toast(`Entry from ${fmtShort(entry.date)} deleted.`, { action: { label: 'Undo', onClick: () => set((s) => ({ ...s, entries: snapshot })) } });
  };

  return (
    <main className="screen entry-detail">
      <NavBar
        title="Entry" onBack={() => back('/history')}
        action={<IconButton label="More" onClick={() => setMenu(true)}><IconDots size={20} stroke={1.75} /></IconButton>}
      />
      <section className="stack center entry-detail__hero">
        <Icon3D name="scale" size="xl" className="pop-in" />
        <WeightValue whole={whole} rest={rest} />
        <p className="t-label c-secondary">{fmtDayRow(entry.date)} · {entry.time}</p>
        <TrendPill delta={diff}>{diffText}</TrendPill>
      </section>
      <div className="pad">
        <div className="list">
          <ListRow
            leading={<Icon3D name="note" size="l" />} title="Note"
            subtitle={entry.note ?? 'None yet. Add one when something stands out.'} onClick={() => logWeight(entry.date)}
          />
          <ListRow leading={<Icon3D name="clock" size="l" />} title="Time" subtitle={`${entry.time} · ${entry.tag ?? 'Morning'}`} />
        </div>
        <div className="stack gap-8 entry-detail__actions">
          <Button kind="secondary" block leading={<IconPencil size={20} stroke={1.75} />} onClick={() => logWeight(entry.date)}>Edit entry</Button>
          <Button kind="ghost" block className="btn--danger-text" leading={<IconTrash size={20} stroke={1.75} />} onClick={() => setConfirm(true)}>Delete entry</Button>
        </div>
      </div>

      <Sheet open={menu} onRequestClose={() => setMenu(false)} label="Entry options">
        <div className="sheet-body">
          <SheetHeader title={fmtDayRow(entry.date)} subtitle={`${fmtW(entry.kg, unit)} at ${entry.time}`} onClose={() => setMenu(false)} />
          <div className="settings-group settings-group--flush">
            <button type="button" className="settings-row is-pressable" onClick={() => { setMenu(false); logWeight(entry.date); }}>
              <span className="settings-row__icon"><IconPencil size={20} stroke={1.75} /></span>
              <span className="settings-row__text"><span className="t-body">Edit entry</span></span>
            </button>
            <button type="button" className="settings-row is-pressable is-destructive" onClick={() => { setMenu(false); setConfirm(true); }}>
              <span className="settings-row__icon"><IconTrash size={20} stroke={1.75} /></span>
              <span className="settings-row__text"><span className="t-body">Delete entry</span></span>
            </button>
          </div>
        </div>
      </Sheet>
      <Dialog
        open={confirm} onClose={() => setConfirm(false)} icon="delete" tone="destructive"
        title="Delete this entry?"
        message={`${fmtW(entry.kg, unit)} on ${fmtDayRow(entry.date)} will be removed. Your trend updates right away.`}
        confirmLabel="Delete entry" onConfirm={remove}
      />
    </main>
  );
}
