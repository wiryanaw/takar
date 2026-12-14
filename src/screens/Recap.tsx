import { useEffect, useMemo, useState } from 'react';
import { IconCopy, IconDownload, IconShare } from '@tabler/icons-react';
import { useStore, sortEntries, trendSeries, trendAt } from '../lib/store';
import { useRouter } from '../lib/router';
import { TODAY, addDays, dayNum, fmtLong, fmtRange, isoWeek, monthName, weekdayShort } from '../lib/date';
import { PageHeader, StatSplit } from '../components/desktop';
import { useDesktop } from '../lib/desktop';
import { fmtW, toUnit } from '../lib/format';
import { Button, IconButton, NavBar, Notice } from '../components/ui';
import { HighlightTile } from '../components/cards';
import { WeekChart } from '../components/charts';
import { Sheet, SheetHeader, toast } from '../components/overlays';
import { drawRecapImage, type RecapImageData } from '../lib/recapImage';

/** Copies text. Falls back to a hidden textarea where the Clipboard API is blocked (plain http on iPhone). */
export async function copyText(text: string) {
  try {
    if (!navigator.clipboard || !window.isSecureContext) throw new Error('no clipboard');
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

/** Uses the system share sheet when there is one, otherwise copies the text. */
export async function shareOrCopy(text: string) {
  const nav = navigator as Navigator & { share?: (d: { text: string; title?: string }) => Promise<void> };
  if (nav.share) {
    try { await nav.share({ title: 'Takar', text }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  if (await copyText(text)) toast('Copied. Paste it anywhere.');
  else toast('Couldn’t copy right now.', { type: 'error' });
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* Share the recap as a story image. The image is drawn when the sheet opens, so tapping
   Share hands the file straight to the system share sheet (iOS needs the tap to be direct). */
function RecapShareSheet({ open, onClose, data, fileName, text }: {
  open: boolean; onClose: () => void; data: RecapImageData; fileName: string; text: string;
}) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string>();
  const key = JSON.stringify(data);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    drawRecapImage(data)
      .then((b) => { if (alive) { setBlob(b); setUrl(URL.createObjectURL(b)); } })
      .catch(() => alive && toast('Couldn’t make the image. Try again.', { type: 'error' }));
    return () => { alive = false; };
  }, [open, key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const file = blob ? new File([blob], fileName, { type: 'image/png' }) : null;
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  const canShareFiles = !!file && !!nav.canShare?.({ files: [file] });

  const share = async () => {
    if (!file || !blob) return;
    if (canShareFiles) {
      try { await navigator.share({ files: [file], title: 'My Takar week' }); onClose(); }
      catch (e) { if ((e as Error).name !== 'AbortError') toast('Couldn’t open sharing. Save the image instead.', { type: 'error' }); }
      return;
    }
    // No file sharing here (desktop browsers, or a plain http link on iPhone): save it instead.
    downloadBlob(blob, fileName);
    toast(window.isSecureContext ? `${fileName} downloaded` : 'Sharing needs an https link. The image was downloaded instead.');
  };

  const save = () => {
    if (!blob) return;
    downloadBlob(blob, fileName);
    toast(`${fileName} downloaded`);
  };

  const copy = async () => {
    if (await copyText(text)) toast('Copied. Paste it anywhere.');
    else toast('Couldn’t copy right now.', { type: 'error' });
  };

  return (
    <Sheet open={open} onRequestClose={onClose} label="Share recap">
      <div className="stack gap-20">
        <SheetHeader title="Share recap" subtitle="A story sized image of your week" onClose={onClose} />
        <div className="share-preview">
          {url ? <img src={url} alt="Your weekly recap as an image" className="share-preview__img" /> : <div className="share-preview__img share-preview__img--loading" aria-label="Making image" />}
        </div>
        <div className="stack gap-8">
          <Button block disabled={!blob} leading={<IconShare size={20} stroke={1.75} />} onClick={share}>Share image</Button>
          <Button kind="secondary" block disabled={!blob} leading={<IconDownload size={20} stroke={1.75} />} onClick={save}>Save image</Button>
          <Button kind="ghost" block leading={<IconCopy size={20} stroke={1.75} />} onClick={copy}>Copy text instead</Button>
        </div>
        <p className="t-caption c-secondary share-hint">On iPhone, Share image opens Instagram, WhatsApp and Save Image to Photos.</p>
      </div>
    </Sheet>
  );
}

export function Recap() {
  const { state } = useStore();
  const { back } = useRouter();
  const unit = state.settings.unit;
  const series = useMemo(() => trendSeries(state.entries), [state.entries]);
  const sorted = useMemo(() => sortEntries(state.entries), [state.entries]);

  const days = Array.from({ length: 7 }, (_, i) => addDays(TODAY, i - 6));
  const week = days.map((d) => sorted.find((e) => e.date === d));
  const logged = week.filter(Boolean) as NonNullable<(typeof week)[number]>[];
  const prevWeek = sorted.filter((e) => e.date >= addDays(TODAY, -13) && e.date <= addDays(TODAY, -7));
  const avg = logged.length ? logged.reduce((a, e) => a + e.kg, 0) / logged.length : 0;
  const prevAvg = prevWeek.length ? prevWeek.reduce((a, e) => a + e.kg, 0) / prevWeek.length : undefined;
  const lowest = logged.reduce((a, e) => (e.kg < a.kg ? e : a), logged[0]);
  const highest = logged.reduce((a, e) => (e.kg > a.kg ? e : a), logged[0]);
  const times = logged.map((e) => e.time).sort();
  const trendNow = series.at(-1)?.trend ?? 0;
  const delta = trendNow - (trendAt(series, addDays(TODAY, -7)) ?? trendNow);
  const notes = logged.filter((e) => e.note).length;

  const goal = state.goal && state.goal.type !== 'track' ? state.goal : null;
  const progress = goal ? Math.max(0, Math.min(1, 1 - Math.abs(trendNow - goal.targetKg) / (Math.abs(state.profile.startKg - goal.targetKg) || 1))) : 0;

  const moved = Math.abs(toUnit(delta, unit));
  const headline = moved < 0.05
    ? `A steady week. Your trend held at ${fmtW(trendNow, unit)}.`
    : `${logged.length >= 5 ? 'A steady week' : 'A lighter week'}. Your trend moved ${moved.toFixed(1)} ${unit} ${delta < 0 ? 'down' : 'up'}.`;
  const body = logged.length
    ? `You weighed in ${logged.length} of 7 days${times.length > 1 ? `, mostly between ${times[0]} and ${times.at(-1)}` : ''}. ${logged.length >= 5 ? 'That consistency makes the trend more accurate.' : 'A few more mornings will sharpen the trend.'}`
    : 'No weigh ins this week. The trend waits for you.';
  const weekend = logged.filter((e) => ['Sat', 'Sun'].includes(weekdayShort(e.date)));
  const weekendHigher = weekend.length > 0 && weekend.reduce((a, e) => a + e.kg, 0) / weekend.length > avg;
  const advice = weekendHigher
    ? 'Keep weighing in before breakfast. Weekend readings ran a little higher, which is normal and already smoothed out.'
    : 'Keep weighing in before breakfast, at about the same time. Small daily swings are normal and already smoothed out.';

  const [shareOpen, setShareOpen] = useState(false);
  const desktop = useDesktop();
  const weekNo = isoWeek(addDays(TODAY, -6));
  const imageData: RecapImageData = {
    eyebrow: `Week ${weekNo} recap · ${fmtRange(addDays(TODAY, -6), TODAY)}`,
    headline,
    days: days.map((d, i) => ({ label: weekdayShort(d), kg: week[i] ? toUnit(week[i]!.kg, unit) : undefined, today: d === TODAY })),
    avg: toUnit(avg, unit),
    avgLabel: `Week average ${fmtW(avg, unit)}`,
    tiles: [
      { icon: 'success', tone: '#e7f8f0', value: `${logged.length} of 7`, label: 'days logged' },
      { icon: 'scale', tone: '#ebefff', value: logged.length ? fmtW(avg, unit) : 'None', label: 'week average' },
      goal
        ? { icon: 'target', tone: '#ffedeb', value: `${Math.round(progress * 100)}%`, label: `of the way to ${toUnit(goal.targetKg, unit).toFixed(0)} ${unit}` }
        : { icon: 'target', tone: '#ffedeb', value: fmtW(trendNow, unit), label: 'trend today' },
      { icon: 'note', tone: '#fff7db', value: String(notes), label: notes === 1 ? 'note written' : 'notes written' },
    ],
  };

  const openShare = () => (logged.length ? setShareOpen(true) : void shareOrCopy(shareText));
  const shareText = `My Takar week: ${logged.length} of 7 days logged, week average ${fmtW(avg, unit)}, trend ${fmtW(trendNow, unit)}.`;

  const weekStart = addDays(TODAY, -6);
  const highlights = (
    <section className="stack gap-12">
      <h2 className="t-heading">Highlights</h2>
      <div className="highlights">
        <HighlightTile index={0} icon="success" tone="green" value={`${logged.length} of 7`} label="days logged" />
        <HighlightTile index={1} icon="scale" tone="blue" value={logged.length ? fmtW(avg, unit) : 'None'} label="week average" />
        {goal
          ? <HighlightTile index={2} icon="target" tone="red" value={`${Math.round(progress * 100)}%`} label={`of the way to ${toUnit(goal.targetKg, unit).toFixed(0)} ${unit}`} />
          : <HighlightTile index={2} icon="target" tone="red" value={fmtW(trendNow, unit)} label="trend today" />}
        <HighlightTile index={3} icon="note" tone="yellow" value={String(notes)} label={notes === 1 ? 'note written' : 'notes written'} />
      </div>
    </section>
  );
  const shareSheet = logged.length > 0 && (
    <RecapShareSheet
      open={shareOpen} onClose={() => setShareOpen(false)} data={imageData}
      fileName={`takar week ${weekNo} recap.png`} text={shareText}
    />
  );

  if (desktop) {
    const sameMonth = monthName(weekStart) === monthName(TODAY);
    return (
      <main className="screen recap">
        <PageHeader title={`Week ${weekNo} recap`} subtitle={sameMonth ? `${dayNum(weekStart)} to ${fmtLong(TODAY)}` : `${fmtLong(weekStart)} to ${fmtLong(TODAY)}`}>
          <Button leading={<IconShare size={20} stroke={1.75} />} onClick={openShare}>Share recap</Button>
        </PageHeader>
        <div className="dk-cols">
          <div className="dk-col dk-recap">
            <header className="stack gap-8">
              <h2 className="dk-recap__headline">{headline}</h2>
              <p className="t-body c-secondary">{body}</p>
            </header>
            {highlights}
            {logged.length > 0 && (
              <section className="stack gap-12">
                <h2 className="t-heading">Your week</h2>
                <div className="card weekchart-card">
                  <WeekChart avg={avg} days={days.map((d, i) => ({ label: weekdayShort(d), kg: week[i]?.kg, today: d === TODAY }))} />
                  <p className="row gap-8 t-caption c-secondary weekchart-legend"><span className="legend-line" aria-hidden />Week average {fmtW(avg, unit)}</p>
                </div>
              </section>
            )}
          </div>
          <aside className="dk-col dk-col--side">
            {logged.length > 0 && (
              <StatSplit items={[
                { value: fmtW(lowest.kg, unit), label: `Lowest · ${weekdayShort(lowest.date)}` },
                { value: fmtW(highest.kg, unit), label: `Highest · ${weekdayShort(highest.date)}` },
                { value: prevAvg ? fmtW(prevAvg, unit) : 'None', label: 'Last week avg' },
              ]} />
            )}
            <Notice title="For next week">{advice}</Notice>
          </aside>
        </div>
        {shareSheet}
      </main>
    );
  }

  return (
    <main className="screen recap">
      <NavBar
        title="Weekly recap" onBack={() => back('/today')}
        action={<IconButton label="Share recap" onClick={openShare}><IconShare size={20} stroke={1.75} /></IconButton>}
      />
      <div className="pad stack gap-28">
        <header className="stack gap-8 recap__head">
          <h1 className="t-title">{headline}</h1>
          <p className="t-body c-secondary">{body}</p>
        </header>

        <section className="stack gap-12">
          <h2 className="t-heading">Highlights</h2>
          <div className="highlights">
            <HighlightTile index={0} icon="success" tone="green" value={`${logged.length} of 7`} label="days logged" />
            <HighlightTile index={1} icon="scale" tone="blue" value={logged.length ? fmtW(avg, unit) : 'None'} label="week average" />
            {goal
              ? <HighlightTile index={2} icon="target" tone="red" value={`${Math.round(progress * 100)}%`} label={`of the way to ${toUnit(goal.targetKg, unit).toFixed(0)} ${unit}`} />
              : <HighlightTile index={2} icon="target" tone="red" value={fmtW(trendNow, unit)} label="trend today" />}
            <HighlightTile index={3} icon="note" tone="yellow" value={String(notes)} label={notes === 1 ? 'note written' : 'notes written'} />
          </div>
        </section>

        {logged.length > 0 && (
          <section className="stack gap-12">
            <h2 className="t-heading">Your week</h2>
            <div className="card weekchart-card">
              <WeekChart avg={avg} days={days.map((d, i) => ({ label: weekdayShort(d), kg: week[i]?.kg, today: d === TODAY }))} />
              <p className="row gap-8 t-caption c-secondary weekchart-legend"><span className="legend-line" aria-hidden />Week average {fmtW(avg, unit)}</p>
            </div>
            <div className="recap-stats">
              <div><p className="t-body-strong">{fmtW(lowest.kg, unit)}</p><p className="t-caption c-secondary">Lowest · {weekdayShort(lowest.date)}</p></div>
              <div><p className="t-body-strong">{fmtW(highest.kg, unit)}</p><p className="t-caption c-secondary">Highest · {weekdayShort(highest.date)}</p></div>
              <div><p className="t-body-strong">{prevAvg ? fmtW(prevAvg, unit) : 'None'}</p><p className="t-caption c-secondary">Last week avg</p></div>
            </div>
          </section>
        )}

        <Notice title="For next week">{advice}</Notice>

        <div className="stack gap-8">
          <Button block onClick={() => back('/today')}>Done</Button>
          <Button kind="ghost" block className="btn--accent-text" leading={<IconShare size={20} stroke={1.75} />} onClick={openShare}>Share recap</Button>
        </div>
      </div>
      {logged.length > 0 && (
        <RecapShareSheet
          open={shareOpen} onClose={() => setShareOpen(false)} data={imageData}
          fileName={`takar week ${weekNo} recap.png`} text={shareText}
        />
      )}
    </main>
  );
}
