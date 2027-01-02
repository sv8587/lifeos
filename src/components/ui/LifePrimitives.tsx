import React, { useRef } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import emptyBotanicalImg from '../../assets/images/empty_editorial_botanical_1798877238184.jpg';
import { useModalMotion } from './MotionPrimitives';

/**
 * Shared LifeOS UI primitives enforcing a single calm, luxury editorial
 * design language across every module without nested boxes or badge clutter.
 */

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, eyebrow, actions }) => (
  <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
    <div className="space-y-1 min-w-0">
      {eyebrow && <p className="life-kicker">{eyebrow}</p>}
      <h1 className="life-title text-2xl sm:text-[2.05rem] leading-tight">{title}</h1>
      {subtitle && <p className="life-subtitle max-w-2xl">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </header>
);

export const SectionHeader: React.FC<{
  title: string;
  meta?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ title, meta, action }) => (
  <div className="flex items-center justify-between gap-3">
    <div className="flex items-baseline gap-2.5 min-w-0">
      <h2 className="font-display text-[16px] font-medium tracking-tight text-[var(--heading-color)] truncate">{title}</h2>
      {meta && <span className="text-xs text-[var(--text-muted)] font-mono-num shrink-0">{meta}</span>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export type EditorialTone = 'white' | 'blush' | 'champagne' | 'sage' | 'slate' | 'lavender' | 'terracotta';

export const PastelCard: React.FC<{
  tone?: EditorialTone;
  className?: string;
  children: React.ReactNode;
}> = ({ tone = 'white', className = '', children }) => {
  const toneClass = tone === 'white' ? '' : `editorial-${tone}`;
  return (
    <div className={`surface-card rounded-2xl p-5 ${toneClass} ${className}`}>
      {children}
    </div>
  );
};

export const MetricCard: React.FC<{
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  tone?: EditorialTone;
  visual?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}> = ({ label, value, detail, tone = 'white', visual, onClick, className = '' }) => {
  const toneClass = tone === 'white' ? '' : `editorial-${tone}`;
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group surface-card rounded-2xl p-4 sm:p-5 text-left flex items-center justify-between gap-3 w-full ${toneClass} ${
        onClick ? 'cursor-pointer editorial-card-hover' : ''
      } ${className}`}
    >
      <div className="min-w-0 space-y-1.5 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-[var(--text-secondary)] truncate">{label}</p>
          {onClick && (
            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          )}
        </div>
        <p className="font-mono-num text-2xl sm:text-[1.7rem] font-semibold tracking-tight text-[var(--heading-color)] leading-none">
          {value}
        </p>
        {detail && <p className="text-[11px] text-[var(--text-muted)] truncate">{detail}</p>}
      </div>
      {visual && <div className="shrink-0">{visual}</div>}
    </Wrapper>
  );
};

export const ProgressRing: React.FC<{
  percent: number;
  size?: number;
  strokeWidth?: number;
  tone?: 'brand' | 'sage' | 'slate' | 'amber' | 'rose';
  label?: React.ReactNode;
}> = ({ percent, size = 48, strokeWidth = 4.5, tone = 'brand', label }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  const stroke =
    tone === 'sage'
      ? 'var(--accent-sage)'
      : tone === 'slate'
        ? 'var(--accent-sky)'
        : tone === 'amber'
          ? 'var(--accent-amber)'
          : tone === 'rose'
            ? 'var(--accent-rose)'
            : 'var(--brand-primary)';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      {label !== undefined && (
        <span className="absolute inset-0 flex items-center justify-center font-mono-num text-[11px] font-semibold text-[var(--heading-color)]">
          {label}
        </span>
      )}
    </div>
  );
};

export const StatDatum: React.FC<{
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  tone?: 'default' | 'lavender' | 'sage' | 'amber' | 'rose' | 'slate' | 'champagne';
}> = ({ label, value, detail, tone = 'default' }) => {
  const toneClass =
    tone === 'lavender'
      ? 'text-[var(--accent-lavender)]'
      : tone === 'sage'
        ? 'text-[var(--accent-sage)]'
        : tone === 'amber' || tone === 'champagne'
          ? 'text-[var(--accent-amber)]'
          : tone === 'rose'
            ? 'text-[var(--accent-rose)]'
            : tone === 'slate'
              ? 'text-[var(--accent-sky)]'
              : 'text-[var(--heading-color)]';

  return (
    <div className="min-w-0 space-y-1">
      <p className="text-xs text-[var(--text-muted)] truncate">{label}</p>
      <p className={`font-mono-num text-xl sm:text-2xl font-medium tracking-tight ${toneClass}`}>
        {value}
      </p>
      {detail && <p className="text-[11px] text-[var(--text-secondary)] truncate">{detail}</p>}
    </div>
  );
};

export const SegmentedTabs = <T extends string>({
  tabs,
  active,
  onChange,
  className = '',
}: {
  tabs: ReadonlyArray<{ id: T; label: string; badge?: string | number }>;
  active: T;
  onChange: (id: T) => void;
  className?: string;
}) => (
  <div
    className={`inline-flex items-center gap-0.5 rounded-xl bg-[var(--surface-sunken)] p-1 border border-[var(--border-subtle)] overflow-x-auto no-scrollbar max-w-full ${className}`}
    role="tablist"
  >
    {tabs.map((tab) => {
      const isActive = tab.id === active;
      return (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onChange(tab.id)}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            isActive
              ? 'bg-[var(--surface)] text-[var(--heading-color)] border border-[var(--border-subtle)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
          }`}
        >
          <span>{tab.label}</span>
          {tab.badge !== undefined && tab.badge !== '' && (
            <span className="ml-1.5 font-mono-num text-[11px] text-[var(--text-muted)]">{tab.badge}</span>
          )}
        </button>
      );
    })}
  </div>
);

export const EmptyState: React.FC<{
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  illustrated?: boolean;
}> = ({ icon: Icon, title, description, action, illustrated = true }) => (
  <div className="py-10 px-4 text-center flex flex-col items-center justify-center gap-3">
    {illustrated ? (
      <div className="w-28 h-20 overflow-hidden rounded-xl opacity-90 dark:opacity-70 dark:mix-blend-luminosity">
        <img
          src={emptyBotanicalImg}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover mix-blend-multiply dark:mix-blend-normal"
        />
      </div>
    ) : Icon ? (
      <div className="h-10 w-10 rounded-xl bg-[var(--surface-sunken)] text-[var(--dusty-rose)] dark:text-[var(--blush-pink)] flex items-center justify-center">
        <Icon className="h-4.5 w-4.5" />
      </div>
    ) : null}
    <div className="space-y-1 max-w-sm">
      <p className="font-display text-sm font-medium text-[var(--heading-color)]">{title}</p>
      {description && <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{description}</p>}
    </div>
    {action && <div className="pt-1">{action}</div>}
  </div>
);

export const ModalShell: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'md', children }) => {
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useModalMotion(open, panelRef, backdropRef);

  if (!open) return null;
  const widthMap = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
  };
  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#22080f]/55 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={`w-full ${widthMap[maxWidth]} max-h-[90vh] flex flex-col rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)] shrink-0">
          <div className="min-w-0">
            <h3 className="font-display text-base font-medium text-[var(--heading-color)] truncate">{title}</h3>
            {subtitle && <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}) => (
  <ModalShell open={open} onClose={onCancel} title={title} maxWidth="sm">
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{description}</p>
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={onCancel} className="life-btn-secondary">
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`inline-flex items-center justify-center rounded-[var(--radius-control)] px-3.5 py-2 text-xs font-medium transition-opacity hover:opacity-90 ${
            destructive
              ? 'bg-[var(--wine-maroon)] text-white dark:bg-[var(--blush-pink)] dark:text-[#220b12]'
              : 'bg-brand'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </ModalShell>
);

export const ProgressBar: React.FC<{
  percent: number;
  tone?: 'lavender' | 'sage' | 'amber' | 'rose' | 'slate' | 'terracotta';
  heightClass?: string;
}> = ({ percent, tone = 'lavender', heightClass = 'h-1.5' }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const fill =
    tone === 'sage'
      ? 'bg-[var(--accent-sage)]'
      : tone === 'amber' || tone === 'terracotta'
        ? 'bg-[var(--accent-amber)]'
        : tone === 'rose'
          ? 'bg-[var(--accent-rose)]'
          : tone === 'slate'
            ? 'bg-[var(--accent-sky)]'
            : 'bg-[var(--brand-primary)]';
  return (
    <div className={`w-full ${heightClass} rounded-full bg-[var(--surface-sunken)] overflow-hidden`}>
      <div
        data-gsap-bar
        className={`h-full rounded-full transition-[width] duration-200 ease-out origin-left ${fill}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};
