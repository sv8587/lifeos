import React, { useRef } from 'react';
import { X } from 'lucide-react';
import { useModalMotion } from './MotionPrimitives';

/**
 * Shared LifeOS UI primitives enforcing a single calm, slightly editorial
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
      <h1 className="life-title text-2xl sm:text-[1.85rem] leading-tight">{title}</h1>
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
      <h2 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)] truncate">{title}</h2>
      {meta && <span className="text-xs text-[var(--text-muted)] font-mono-num shrink-0">{meta}</span>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export const StatDatum: React.FC<{
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  tone?: 'default' | 'lavender' | 'sage' | 'amber' | 'rose';
}> = ({ label, value, detail, tone = 'default' }) => {
  const toneClass =
    tone === 'lavender'
      ? 'text-[var(--accent-lavender)]'
      : tone === 'sage'
        ? 'text-[var(--accent-sage)]'
        : tone === 'amber'
          ? 'text-[var(--accent-amber)]'
          : tone === 'rose'
            ? 'text-[var(--accent-rose)]'
            : 'text-[var(--text-primary)]';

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
    className={`inline-flex items-center gap-0.5 rounded-lg bg-[var(--surface-sunken)] p-1 overflow-x-auto no-scrollbar max-w-full ${className}`}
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
          className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            isActive
              ? 'bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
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
}> = ({ icon: Icon, title, description, action }) => (
  <div className="py-10 px-4 text-center flex flex-col items-center justify-center gap-2.5">
    {Icon && (
      <div className="h-9 w-9 rounded-lg bg-[var(--surface-sunken)] text-[var(--text-muted)] flex items-center justify-center">
        <Icon className="h-4 w-4" />
      </div>
    )}
    <p className="text-sm font-medium text-[var(--text-primary)]">{title}</p>
    {description && <p className="text-xs text-[var(--text-secondary)] max-w-sm leading-relaxed">{description}</p>}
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={`w-full ${widthMap[maxWidth]} max-h-[90vh] flex flex-col rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)] shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] truncate">{title}</h3>
            {subtitle && <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] shrink-0"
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
          className={`inline-flex items-center justify-center rounded-lg px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 ${
            destructive ? 'bg-[#b0556e] dark:bg-[#d98299] dark:text-[#160b0f]' : 'bg-brand'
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
  tone?: 'lavender' | 'sage' | 'amber' | 'rose';
  heightClass?: string;
}> = ({ percent, tone = 'lavender', heightClass = 'h-1.5' }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const fill =
    tone === 'sage'
      ? 'bg-[var(--accent-sage)]'
      : tone === 'amber'
        ? 'bg-[var(--accent-amber)]'
        : tone === 'rose'
          ? 'bg-[var(--accent-rose)]'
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
