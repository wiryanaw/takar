import { IconCalendar, IconChartLine, IconHome, IconUser } from '@tabler/icons-react';
import { useRouter } from '../lib/router';

const TABS = [
  { path: '/today', label: 'Today', Icon: IconHome },
  { path: '/trends', label: 'Trends', Icon: IconChartLine },
  { path: '/history', label: 'History', Icon: IconCalendar },
  { path: '/profile', label: 'Profile', Icon: IconUser },
];

/** Floating tab bar. Active tab: neutral pill + SemiBold label, so state never relies on colour alone.
    The pill glides between tabs; the screens themselves switch instantly. */
export function TabBar() {
  const { path, go } = useRouter();
  const active = Math.max(0, TABS.findIndex((t) => path === t.path || path.startsWith(`${t.path}/`)));
  return (
    <div className="bottom-bar">
      <div className="bottom-bar__blur" aria-hidden />
      <nav className="tabbar" aria-label="Main">
        <span className="tabbar__pill" style={{ transform: `translateX(calc(${active} * (100% + 2px)))` }} aria-hidden />
        {TABS.map(({ path: p, label, Icon }, i) => (
          <button
            key={p} type="button" className={`tab ${i === active ? 'is-active' : ''}`} aria-current={i === active ? 'page' : undefined}
            onClick={() => (i === active ? window.scrollTo({ top: 0, behavior: 'smooth' }) : go(p, { dir: 'tab' }))}
          >
            <Icon size={24} stroke={i === active ? 2 : 1.6} aria-hidden />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
