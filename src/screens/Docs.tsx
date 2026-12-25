import { useMemo, useState } from 'react';
import { useRouter } from '../lib/router';
import { Button, Chip, NavBar, Notice, SearchField, SectionLabel, StickyTop } from '../components/ui';
import { prefersReducedMotion } from '../lib/motion';
import { FAQItem, KeyPointsCard } from '../components/cards';
import type { Icon3DName } from '../components/ui';
import { PageHeader, SectionNav, SideList } from '../components/desktop';
import { useDesktop } from '../lib/desktop';
import { IconChartLine, IconFileText, IconMail, IconSettings, IconShareplay, IconShieldLock, IconUser } from '@tabler/icons-react';

const POLICY_NAV = [
  { id: 'short', label: 'The short version', Icon: IconShieldLock },
  { id: 'collect', label: 'What we collect', Icon: IconFileText },
  { id: 'use', label: 'How we use your data', Icon: IconChartLine },
  { id: 'share', label: 'Who we share it with', Icon: IconShareplay },
  { id: 'choices', label: 'Your choices', Icon: IconSettings },
  { id: 'contact', label: 'Contact us', Icon: IconMail },
];
const POLICY_IDS: Record<string, string> = { 'What we collect': 'collect', 'How we use your data': 'use', 'Who we share it with': 'share', 'Your choices': 'choices', 'How long we keep it': 'keep', 'Contact us': 'contact' };

/* =======================================================================
   Privacy policy
   ======================================================================= */

const POLICY: { title: string; body: string }[] = [
  { title: 'What we collect', body: 'Your Google name and email to create your account. The weights, measurements and notes you add. Your reminder time and settings. Basic device details so reminders and the app work properly. On our website we count visits, sign in taps, new accounts and finished setups, with the site you came from, your country and the kind of device and browser. No cookies, and never linked to your account. That’s all.' },
  { title: 'How we use your data', body: 'To show your trend, recaps and goal progress, send the reminders you turn on, and keep your account secure. We look at anonymous, grouped usage numbers to improve Takar, never your individual entries.' },
  { title: 'Who we share it with', body: 'Only the services that keep Takar running: Supabase, which stores your account and entries, Google for sign in, and Umami, which counts website visits and new sign ups. Umami never gets your name, email or entries. None of them can use your data for anything else. We never sell your data.' },
  { title: 'Your choices', body: 'Export everything as a CSV from Profile. Delete any entry. Turn reminders off at any time. Delete your account and all your data from Profile, Data, Delete all data.' },
  { title: 'How long we keep it', body: 'For as long as you have an account. When you delete something, it leaves the app right away and our backups within 30 days.' },
  { title: 'Contact us', body: 'Questions or requests? Email privacy@takar.app and we’ll reply within 30 days.' },
];

export function PrivacyPolicy() {
  const { back } = useRouter();
  const desktop = useDesktop();
  const content = (
    <>
        <div id="sec-short"><KeyPointsCard
          icon="privacy" title="The short version" subtitle="What matters most"
          points={['We only keep what you enter', 'Only you can see your entries', 'We never sell your data or use it for ads', 'Export or delete everything any time']}
        /></div>
        {POLICY.map((s) => (
          <section key={s.title} id={`sec-${POLICY_IDS[s.title]}`} className="stack gap-8">
            <h2 className="t-heading">{s.title}</h2>
            <p className="t-body c-secondary">{s.body}</p>
          </section>
        ))}
        <Button kind="secondary" block onClick={() => { location.href = 'mailto:privacy@takar.app'; }}>Email the privacy team</Button>
    </>
  );
  if (desktop) {
    return (
      <main className="screen doc">
        <PageHeader title="Privacy policy" subtitle="Last updated 25 December 2026" />
        <div className="dk-doc">
          <SectionNav items={POLICY_NAV} label="On this page" heading="On this page" />
          <div className="stack gap-24 dk-doc__body">{content}</div>
        </div>
      </main>
    );
  }
  return (
    <main className="screen doc">
      <StickyTop><NavBar title="Privacy policy" onBack={() => back('/profile')} /></StickyTop>
      <div className="pad stack gap-24 doc__body">
        <p className="t-label c-secondary">Last updated 25 December 2026</p>
        {content}
      </div>
    </main>
  );
}

/* =======================================================================
   Help and FAQ
   ======================================================================= */

type Topic = 'privacy' | 'tracking' | 'account';
const TOPICS: { value: Topic; label: string; section: string; card: { icon: Icon3DName; title: string; points: string[] } }[] = [
  { value: 'privacy', label: 'Privacy', section: 'Privacy and data', card: { icon: 'privacy', title: 'Your data stays yours', points: ['We only keep what you enter', 'Never sold or used for ads', 'Export everything as a CSV', 'Delete everything any time'] } },
  { value: 'tracking', label: 'Tracking', section: 'Tracking', card: { icon: 'scale', title: 'The trend is the point', points: ['Weigh in each morning if you can', 'Daily swings are smoothed out', 'Missed days are fine', 'Your goal date follows the trend'] } },
  { value: 'account', label: 'Account', section: 'Account', card: { icon: 'profile', title: 'Your account', points: ['Sign in with Google, no password', 'Your entries stay saved', 'Switch between kg and lb any time', 'Delete your account from Profile'] } },
];

const FAQ: Record<Topic, { q: string; a: string }[]> = {
  privacy: [
    { q: 'Do you sell my data?', a: 'Never. Takar is paid for by the people who use it, not by advertisers.' },
    { q: 'Who can see my entries?', a: 'Only you, when you’re signed in. Takar staff can’t browse your weights, measurements or notes.' },
  ],
  tracking: [
    { q: 'Why do I see a trend instead of my daily weight?', a: 'Daily weight can swing 1 to 2 kg from water, salt and sleep. The trend smooths those swings so you see real change.' },
    { q: 'I missed a few days. Is that a problem?', a: 'Not at all. The trend carries over missed days and picks up again with your next entry.' },
  ],
  account: [
    { q: 'How do I sign out?', a: 'Go to Profile and tap Sign out at the bottom. Your entries stay saved.' },
    { q: 'Can I switch between kg and lb?', a: 'Yes. Go to Profile, then Weight unit. Past entries convert automatically.' },
  ],
};

const TOPIC_ICONS = { privacy: IconShieldLock, tracking: IconChartLine, account: IconUser };

export function HelpFAQ() {
  const { back } = useRouter();
  const desktop = useDesktop();
  const [topic, setTopic] = useState<Topic>('privacy');
  const [q, setQ] = useState('');
  // The chosen topic moves to the top, so bring the reader back up to see it.
  const pickTopic = (v: Topic) => {
    setTopic(v);
    if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };
  const query = q.trim().toLowerCase();
  const t = TOPICS.find((x) => x.value === topic)!;

  // Searching shows matches from every topic; otherwise the chosen topic comes first, then the rest.
  const sections = useMemo(() => {
    const order = [topic, ...TOPICS.map((x) => x.value).filter((v) => v !== topic)];
    return order.map((v) => ({
      topic: TOPICS.find((x) => x.value === v)!,
      items: FAQ[v].filter((f) => !query || `${f.q} ${f.a}`.toLowerCase().includes(query)),
    })).filter((s) => s.items.length);
  }, [topic, query]);

  const faqSections = (
    <>
      {sections.map((s) => (
        <section key={s.topic.value}>
          <SectionLabel>{s.topic.section}</SectionLabel>
          <div className="faq-list">
            {s.items.map((f, i) => <FAQItem key={f.q} q={f.q} a={f.a} defaultOpen={!query && s.topic.value === topic && i < 2} />)}
          </div>
        </section>
      ))}
      {query && !sections.length && (
        <p className="t-body c-secondary center" style={{ padding: '32px 0' }}>Nothing matches “{q.trim()}”. Try a shorter word.</p>
      )}
      <Notice title="Still need help?">Email support@takar.app. A real person replies within two working days.</Notice>
    </>
  );

  if (desktop) {
    return (
      <main className="screen doc">
        <PageHeader title="Help & FAQ" subtitle="Answers about tracking, privacy and your account" />
        <div className="dk-doc">
          <SideList
            label="Topics" heading="Topics" value={topic} onPick={(v) => pickTopic(v as Topic)}
            items={TOPICS.map((x) => ({ id: x.value, label: x.section, Icon: TOPIC_ICONS[x.value] }))}
          />
          <div className="stack gap-16 dk-doc__body">
            <SearchField value={q} onChange={setQ} placeholder="Search help" />
            {!query && (
              <div key={topic} className="swap-in">
                <KeyPointsCard icon={t.card.icon} title={t.card.title} subtitle="The short version" points={t.card.points} />
              </div>
            )}
            {faqSections}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="screen doc">
      <StickyTop className="sticky-top--chips">
        <NavBar title="Help & FAQ" onBack={() => back('/profile')} />
        <div className="pad stack gap-16 doc__filters">
          <SearchField value={q} onChange={setQ} placeholder="Search help" />
          {!query && (
            <div className="chips chips--scroll" role="group" aria-label="Topic">
              {TOPICS.map((x) => <Chip key={x.value} selected={x.value === topic} onClick={() => pickTopic(x.value)}>{x.label}</Chip>)}
            </div>
          )}
        </div>
      </StickyTop>
      <div className="pad stack gap-16 doc__body doc__body--faq">
        {!query && (
          <>
            <div key={topic} className="swap-in">
              <KeyPointsCard icon={t.card.icon} title={t.card.title} subtitle="The short version" points={t.card.points} />
            </div>
          </>
        )}
        {faqSections}
      </div>
    </main>
  );
}
