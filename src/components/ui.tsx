import {
  forwardRef, useContext, useEffect, useLayoutEffect, useRef, useState, useId,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from 'react';
import {
  IconArrowLeft, IconCheck, IconChevronRight, IconInfoCircle, IconLoader2, IconSearch, IconX,
} from '@tabler/icons-react';
import { InModalCtx } from '../lib/desktop';

/* ---------- 3D icons (Takar set) ---------- */

export type Icon3DName =
  | 'scale' | 'tape' | 'camera' | 'target' | 'weekly' | 'success' | 'delete' | 'warning'
  | 'info' | 'note' | 'bell' | 'clock' | 'profile' | 'signout' | 'privacy' | 'help';

const SIZES = { s: 24, m: 32, l: 48, xl: 80 } as const;

/** Always upright and front facing. Decorative unless a label is given. */
export function Icon3D({ name, size = 'l', label, className = '' }: { name: Icon3DName; size?: keyof typeof SIZES; label?: string; className?: string }) {
  const px = SIZES[size];
  return (
    <img
      src={`/icons3d/${name}.svg`} width={px} height={px} className={`icon3d ${className}`}
      alt={label ?? ''} aria-hidden={label ? undefined : true} draggable={false}
    />
  );
}

/* ---------- Buttons ---------- */

type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'destructive';
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: ButtonKind; size?: 'large' | 'small'; leading?: ReactNode; trailing?: ReactNode; loading?: boolean; block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { kind = 'primary', size = 'large', leading, trailing, loading, block, className = '', children, disabled, ...rest }, ref,
) {
  return (
    <button
      ref={ref} type="button" {...rest} disabled={disabled || loading}
      className={`btn btn--${kind} btn--${size} ${block ? 'btn--block' : ''} ${loading ? 'is-loading' : ''} ${className}`}
    >
      <span className="btn__content">
        {loading ? <IconLoader2 size={20} className="spin" aria-hidden /> : leading}
        <span>{children}</span>
        {trailing}
      </span>
    </button>
  );
});

export function IconButton({ label, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} className={`icon-btn ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function BackButton({ onClick }: { onClick: () => void }) {
  // In a desktop modal the screen sits over the page, so going back means closing it.
  const inModal = useContext(InModalCtx);
  if (inModal) return <IconButton label="Close" onClick={onClick}><IconX size={20} stroke={1.75} /></IconButton>;
  return <IconButton label="Back" onClick={onClick}><IconArrowLeft size={20} stroke={1.75} /></IconButton>;
}

/* ---------- Chip ---------- */

export function Chip({ selected, children, className = '', leading, trailing, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean; leading?: ReactNode; trailing?: ReactNode }) {
  return (
    <button type="button" aria-pressed={selected} className={`chip ${selected ? 'is-selected' : ''} ${className}`} {...rest}>
      {leading}{children}{trailing}
    </button>
  );
}

/* ---------- Segmented (sliding pill) ---------- */

export interface SegOption<T extends string> { value: T; label: string; icon?: ReactNode }

export function Segmented<T extends string>({ options, value, onChange, label, className = '' }: {
  options: SegOption<T>[]; value: T; onChange: (v: T) => void; label: string; className?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current?.querySelector<HTMLElement>(`[data-value="${value}"]`);
    if (el) setThumb({ x: el.offsetLeft, w: el.offsetWidth });
  }, [value, options.length]);
  return (
    <div ref={wrap} className={`seg ${className}`} role="radiogroup" aria-label={label}>
      {thumb && <span className="seg__thumb" style={{ transform: `translateX(${thumb.x}px)`, width: thumb.w }} aria-hidden />}
      {options.map((o) => (
        <button
          key={o.value} type="button" role="radio" aria-checked={o.value === value} data-value={o.value}
          className={`seg__opt ${o.icon ? 'has-icon' : ''} ${o.value === value ? 'is-active' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.icon}{o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Toggle ---------- */

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label}
      className={`toggle ${checked ? 'is-on' : ''}`} onClick={(e) => { e.stopPropagation(); onChange(!checked); }}
    >
      <span className="toggle__knob" />
    </button>
  );
}

/* ---------- Input field ---------- */

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label?: string; value: string; onChange: (v: string) => void; suffix?: string; helper?: string; error?: string; clearable?: boolean;
}

export const InputField = forwardRef<HTMLInputElement, FieldProps>(function InputField(
  { label, value, onChange, suffix, helper, error, clearable = true, className = '', id, ...rest }, ref,
) {
  const autoId = useId();
  const fid = id ?? autoId;
  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`}>
      {label && <label className="field__label t-label" htmlFor={fid}>{label}</label>}
      <div className="field__box">
        <input
          ref={ref} id={fid} className="field__input" value={value} onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error} aria-describedby={helper || error ? `${fid}-help` : undefined} {...rest}
        />
        {clearable && value && !rest.readOnly && (
          <button type="button" className="field__clear" aria-label="Clear" onMouseDown={(e) => e.preventDefault()} onClick={() => onChange('')}>
            <IconX size={12} stroke={3} />
          </button>
        )}
        {suffix && <span className="field__suffix">{suffix}</span>}
      </div>
      {(error || helper) && <p id={`${fid}-help`} className={`field__help t-caption ${error ? 'c-error' : 'c-secondary'}`}>{error || helper}</p>}
    </div>
  );
});

export function SearchField({ value, onChange, placeholder, autoFocus, onSubmit, inputRef }: {
  value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean; onSubmit?: () => void; inputRef?: React.Ref<HTMLInputElement>;
}) {
  return (
    <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); onSubmit?.(); }}>
      <IconSearch size={18} stroke={2} className="search__icon" aria-hidden />
      <input
        ref={inputRef} className="search__input" type="search" value={value} placeholder={placeholder} autoFocus={autoFocus} data-autofocus={autoFocus || undefined}
        onChange={(e) => onChange(e.target.value)} enterKeyHint="search" aria-label={placeholder}
      />
      {value && (
        <button type="button" className="search__clear" aria-label="Clear search" onClick={() => onChange('')}>
          <IconX size={12} stroke={3} />
        </button>
      )}
    </form>
  );
}

/* ---------- Identity ---------- */

export function Avatar({ name, size = 40, src }: { name: string; size?: number; src?: string }) {
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || 'T';
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size >= 56 ? (size >= 80 ? 28 : 20) : 14, fontWeight: size >= 56 ? 600 : 500 }} aria-hidden>
      {src ? <img src={src} alt="" referrerPolicy="no-referrer" /> : initials}
    </span>
  );
}

export function Logo({ height = 40 }: { height?: number }) {
  return <img src="/brand/logo.svg" alt="Takar" height={height} width={height * 3} className="logo" />;
}

/* ---------- Text blocks ---------- */

export function Notice({ title, children, icon }: { title?: string; children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="notice">
      <span className="notice__icon">{icon ?? <IconInfoCircle size={18} stroke={2} />}</span>
      <div>
        {title && <p className="t-body-strong c-accent">{title}</p>}
        <p className="t-label notice__body">{children}</p>
      </div>
    </div>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="section-label t-label">{children}</p>;
}

/** iOS style inset group: white card, 1px border, radius 20, section label as the first line inside. */
export function SettingsCard({ label, children, id }: { label: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="settings-card" aria-label={label}>
      <p className="settings-card__label t-label">{label}</p>
      <div className="settings-group">{children}</div>
    </section>
  );
}

export function SectionHeader({ title, meta, action }: { title: string; meta?: ReactNode; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="section-header">
      <h2 className="t-heading">{title}</h2>
      {meta && <span className="t-label c-secondary">{meta}</span>}
      {action && <button type="button" className="link t-label" onClick={action.onClick}>{action.label}</button>}
    </div>
  );
}

/* ---------- Navigation bars ---------- */

export function NavBar({ title, onBack, action }: { title?: string; onBack?: () => void; action?: ReactNode }) {
  return (
    <header className="navbar">
      <div className="navbar__side">{onBack && <BackButton onClick={onBack} />}</div>
      {title && <h1 className="navbar__title t-body-strong">{title}</h1>}
      <div className="navbar__side navbar__side--end">{action}</div>
    </header>
  );
}

/**
 * Pins its children to the top while the page scrolls. White, so content slides under it;
 * a hairline appears only once something is underneath. Covers the notch in home screen mode.
 */
export function StickyTop({ children, divider = true, className = '' }: { children: ReactNode; divider?: boolean; className?: string }) {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 1);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return <div className={`sticky-top ${divider && stuck ? 'is-stuck' : ''} ${className}`}>{children}</div>;
}

export function LargeTitleBar({ title, action, className = '' }: { title: string; action?: ReactNode; className?: string }) {
  return (
    <header className={`large-title ${className}`}>
      <h1 className="t-title">{title}</h1>
      {action}
    </header>
  );
}

/**
 * Large title on the left at rest. Once it scrolls under the bar, a compact title
 * slides in to the centre of a pinned white bar (iOS style collapsing title).
 */
export function CollapsingTitleBar({ title }: { title: string }) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const onScroll = () => setCollapsed(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <>
      <div className={`sticky-top collapse-bar ${collapsed ? 'is-collapsed' : ''}`}>
        <div className="navbar">
          <div className="navbar__side" />
          <p className="navbar__title t-body-strong collapse-bar__title" aria-hidden>{title}</p>
          <div className="navbar__side" />
        </div>
      </div>
      <LargeTitleBar title={title} className="collapse-large" />
    </>
  );
}

export function UnderlineTabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current?.querySelector<HTMLElement>(`[data-value="${value}"]`);
    if (el) setBar({ x: el.offsetLeft, w: el.offsetWidth });
  }, [value]);
  return (
    <div className="utabs" role="tablist" ref={wrap}>
      {tabs.map((t) => (
        <button
          key={t.value} type="button" role="tab" aria-selected={t.value === value} data-value={t.value}
          className={`utabs__tab t-body-strong ${t.value === value ? 'is-active' : ''}`} onClick={() => onChange(t.value)}
        >
          {t.label}
        </button>
      ))}
      {bar && <span className="utabs__bar" style={{ transform: `translateX(${bar.x}px) scaleX(${bar.w})` }} aria-hidden />}
    </div>
  );
}

export function StepProgress({ total, current, onBack }: { total: number; current: number; onBack: () => void }) {
  return (
    <div className="steps">
      <BackButton onClick={onBack} />
      <div className="steps__bars" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={current} aria-label={`Step ${current} of ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className="steps__seg"><span className={`steps__fill ${i < current ? 'is-on' : ''}`} style={{ transitionDelay: i === current - 1 ? '60ms' : '0ms' }} /></span>
        ))}
      </div>
      <span className="t-caption c-secondary steps__count">{current} of {total}</span>
    </div>
  );
}

/* ---------- Rows ---------- */

export function ListRow({ leading, title, subtitle, value, valueSub, onClick, className = '' }: {
  leading?: ReactNode; title: ReactNode; subtitle?: ReactNode; value?: ReactNode; valueSub?: ReactNode; onClick?: () => void; className?: string;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} className={`list-row ${onClick ? 'is-pressable' : ''} ${className}`} onClick={onClick}>
      {leading && <span className="list-row__lead">{leading}</span>}
      <span className="list-row__text">
        <span className="t-body-strong">{title}</span>
        {subtitle && <span className="t-label c-secondary list-row__sub">{subtitle}</span>}
      </span>
      {(value || valueSub) && (
        <span className="list-row__value">
          <span className="t-body-strong">{value}</span>
          <span className="t-label c-secondary">{valueSub ?? '​'}</span>
        </span>
      )}
    </Tag>
  );
}

type SettingsTrailing = 'chevron' | 'toggle' | 'check' | 'none';
export function SettingsRow({ icon, title, subtitle, value, trailing = 'chevron', checked, onToggle, onClick, destructive }: {
  icon?: ReactNode; title: string; subtitle?: string; value?: ReactNode; trailing?: SettingsTrailing;
  checked?: boolean; onToggle?: (v: boolean) => void; onClick?: () => void; destructive?: boolean;
}) {
  const pressable = trailing !== 'toggle' && !!onClick;
  const Tag = pressable ? 'button' : 'div';
  return (
    <Tag
      type={pressable ? 'button' : undefined} onClick={pressable ? onClick : undefined}
      className={`settings-row ${pressable ? 'is-pressable' : ''} ${destructive ? 'is-destructive' : ''}`}
      role={trailing === 'check' ? 'radio' : undefined} aria-checked={trailing === 'check' ? !!checked : undefined}
    >
      {icon && <span className="settings-row__icon">{icon}</span>}
      <span className="settings-row__text">
        <span className="t-body">{title}</span>
        {subtitle && <span className="t-caption c-secondary">{subtitle}</span>}
      </span>
      {value != null && <span className="t-label c-secondary settings-row__value">{value}</span>}
      {trailing === 'chevron' && <IconChevronRight size={18} className="settings-row__chev" aria-hidden />}
      {trailing === 'toggle' && <Toggle checked={!!checked} onChange={(v) => onToggle?.(v)} label={title} />}
      {trailing === 'check' && <IconCheck size={20} className={`settings-row__check ${checked ? 'is-on' : ''}`} aria-hidden />}
    </Tag>
  );
}

export function OptionCard({ title, subtitle, meta, badge, selected, onClick }: {
  title: string; subtitle?: string; meta?: string; badge?: string; selected: boolean; onClick: () => void;
}) {
  return (
    <button type="button" role="radio" aria-checked={selected} className={`option ${selected ? 'is-selected' : ''}`} onClick={onClick}>
      <span className="option__text">
        <span className="t-body-strong">{title}</span>
        {subtitle && <span className="t-label c-secondary">{subtitle}</span>}
        {badge && <span className="badge t-caption">{badge}</span>}
      </span>
      {meta && <span className={`t-label option__meta ${selected ? '' : 'c-secondary'}`}>{meta}</span>}
      <span className="radio" aria-hidden><IconCheck size={14} stroke={3} /></span>
    </button>
  );
}

/* ---------- Weight hero (split number) ---------- */

export function WeightValue({ whole, rest, size = 'xl', className = '' }: { whole: string; rest: string; size?: 'xl' | 'l' | 'm'; className?: string }) {
  return (
    <span className={`wv wv--${size} ${className}`} aria-label={`${whole}${rest}`}>
      <span className="wv__whole" aria-hidden>{whole}</span>
      <span className="wv__rest" aria-hidden>{rest}</span>
    </span>
  );
}
