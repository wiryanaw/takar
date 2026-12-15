import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { IconCalendar, IconChartLine, IconHome, IconPlus, IconSearch, IconUser } from '@tabler/icons-react';
import { useRouter } from '../lib/router';
import { useStore, type Entry } from '../lib/store';
import { useActions } from '../lib/actions';
import { InModalCtx } from '../lib/desktop';
import { TODAY, addDays, weekdayShort } from '../lib/date';
import { Avatar, Button, Logo } from './ui';
import { Sheet } from './overlays';

/* =======================================================================
   Desktop building blocks (Figma 71:4004): brand row, page header,
   floating dock, stat split, and the modal that hosts phone routes.
   ======================================================================= */

/** Logo left, avatar right. Sits above every signed in desktop page. */
export function DesktopBrand() {
  const { state } = useStore();
  const { go } = useRouter();
  return (
    <div className="dk-brand">
      <button type="button" className="dk-brand__logo" aria-label="Takar, go to Today" onClick={() => go('/today', { dir: 'tab' })}>
        <Logo height={40} />
      </button>
      <button type="button" className="avatar-btn" aria-label="Profile" onClick={() => go('/profile', { dir: 'tab' })}>
        <Avatar name={state.profile.fullName} src={state.profile.avatar} />
      </button>
    </div>
  );
}

/** Page title for desktop, with an optional subtitle and actions on the right. */
export function PageHeader({ title, subtitle, children }: { title: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="dk-header">
      <div className="dk-header__text">
        <h1 className="t-title">{title}</h1>
        {subtitle && <p className="t-body c-secondary">{subtitle}</p>}
      </div>
      {children && <div className="dk-header__actions">{children}</div>}
    </header>
  );
}

/** Looks like a search field; opens the search modal. */
export function SearchLauncher() {
  const { go } = useRouter();
  return (
    <button type="button" className="search search--fake dk-search" onClick={() => go('/search')}>
      <IconSearch size={18} stroke={2} className="search__icon" aria-hidden />
      <span>Search entries</span>
    </button>
  );
}

/** Three stats side by side with hairline dividers. */
export function StatSplit({ items }: { items: { value: string; label: string }[] }) {
  return (
    <div className="recap-stats">
      {items.map((it) => (
        <div key={it.label}><p className="t-body-strong">{it.value}</p><p className="t-caption c-secondary">{it.label}</p></div>
      ))}
    </div>
  );
}

const NAV = [
  { path: '/today', label: 'Today', Icon: IconHome },
  { path: '/trends', label: 'Trends', Icon: IconChartLine },
  { path: '/history', label: 'History', Icon: IconCalendar },
  { path: '/profile', label: 'Profile', Icon: IconUser },
];

/** Floating dock centred at the bottom: four sections and Log weight.
    Same rule as the phone tab bar: active = neutral pill + SemiBold, never colour alone.
    Switching sections happens many times a day, so nothing animates but the press. */
export function Dock({ path }: { path: string }) {
  const { go } = useRouter();
  const { logWeight } = useActions();
  const active = path === '/recap' ? 0 : NAV.findIndex((t) => path === t.path || path.startsWith(`${t.path}/`));
  return (
    <div className="bottom-bar bottom-bar--dock">
      <div className="bottom-bar__blur" aria-hidden />
      <nav className="dock" aria-label="Main">
        {NAV.map(({ path: p, label, Icon }, i) => (
          <button
            key={p} type="button" className={`dock__item ${i === active ? 'is-active' : ''}`} aria-current={i === active ? 'page' : undefined}
            onClick={() => (path === p ? window.scrollTo({ top: 0, behavior: 'smooth' }) : go(p, { dir: 'tab' }))}
          >
            <Icon size={20} stroke={i === active ? 2 : 1.6} aria-hidden />
            {label}
          </button>
        ))}
        <span className="dock__gap" aria-hidden />
        <Button size="small" leading={<IconPlus size={18} stroke={2} />} onClick={() => logWeight()}>Log weight</Button>
      </nav>
    </div>
  );
}

/** Hosts a phone route (search, goal setup, entry, edit profile) over the desktop page. */
export function RouteModal({ panel = false, label, onClose, className = '', children }: { panel?: boolean; label: string; onClose: () => void; className?: string; children: ReactNode }) {
  return (
    <Sheet open onRequestClose={onClose} label={label} variant={panel ? 'panel' : 'dialog'} className={`route-modal ${className}`}>
      <InModalCtx.Provider value>{children}</InModalCtx.Provider>
    </Sheet>
  );
}

/* ---------- Shared numbers ---------- */

export function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** Lowest and highest of the last 7 days, plus the week before's average. */
export function weekStats(sorted: Entry[]) {
  const from = addDays(TODAY, -6);
  const logged = sorted.filter((e) => e.date >= from && e.date <= TODAY);
  const prev = sorted.filter((e) => e.date >= addDays(TODAY, -13) && e.date <= addDays(TODAY, -7));
  if (!logged.length) return null;
  const lowest = logged.reduce((a, e) => (e.kg < a.kg ? e : a), logged[0]);
  const highest = logged.reduce((a, e) => (e.kg > a.kg ? e : a), logged[0]);
  const prevAvg = prev.length ? prev.reduce((a, e) => a + e.kg, 0) / prev.length : undefined;
  return { lowest, highest, prevAvg, lowDay: weekdayShort(lowest.date), highDay: weekdayShort(highest.date) };
}

/* ---------- Section list (Profile, Privacy policy) ---------- */

type NavItem = { id: string; label: string; Icon: ComponentType<{ size?: number; stroke?: number; 'aria-hidden'?: boolean }> };

/** Left column list that follows the scroll and jumps to a section (ids are "sec-<id>"). */
export function SectionNav({ items, label, heading }: { items: NavItem[]; label: string; heading?: string }) {
  const [active, setActive] = useState(items[0].id);
  useEffect(() => {
    const onScroll = () => {
      let cur = items[0].id;
      for (const it of items) {
        const el = document.getElementById(`sec-${it.id}`);
        if (el && el.getBoundingClientRect().top <= 140) cur = it.id;
      }
      if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) cur = items.at(-1)!.id;
      setActive(cur);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [items]);
  const jump = (id: string) => {
    const el = document.getElementById(`sec-${id}`);
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 32, behavior: reduce ? 'auto' : 'smooth' });
    setActive(id);
  };
  return <SideList items={items} label={label} heading={heading} value={active} onPick={jump} />;
}

/** The list itself: also used for picking a topic (Help & FAQ). */
export function SideList({ items, label, heading, value, onPick }: { items: NavItem[]; label: string; heading?: string; value: string; onPick: (id: string) => void }) {
  return (
    <nav className="dk-sidenav" aria-label={label}>
      {heading && <p className="t-caption dk-sidenav__label">{heading}</p>}
      {items.map(({ id, label: l, Icon }) => (
        <button key={id} type="button" className={`dk-sidenav__item ${value === id ? 'is-active' : ''}`} aria-current={value === id ? 'true' : undefined} onClick={() => onPick(id)}>
          <Icon size={18} stroke={1.75} aria-hidden />{l}
        </button>
      ))}
    </nav>
  );
}
