import clsx from 'clsx';

export function Panel({ title, icon: Icon, actions, className, bodyClassName, children, dense }) {
  return (
    <section className={clsx('panel flex min-h-0 flex-col overflow-hidden', className)}>
      {(title || actions) && (
        <header className="flex shrink-0 items-center gap-2 border-b border-carbon-700 px-3 py-2">
          {Icon && <Icon size={13} className="text-carbon-400" />}
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-carbon-300">
            {title}
          </h2>
          <div className="ml-auto flex items-center gap-1">{actions}</div>
        </header>
      )}
      <div
        className={clsx(
          'min-h-0 flex-1 overflow-y-auto',
          dense ? 'p-0' : 'p-3',
          bodyClassName,
        )}
      >
        {children}
      </div>
    </section>
  );
}

export function Segmented({ value, onChange, options, className, size = 'md' }) {
  return (
    <div
      className={clsx(
        'inline-flex items-center gap-0.5 rounded-lg border border-carbon-700 bg-carbon-850 p-0.5',
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            title={opt.title ?? opt.label}
            className={clsx(
              'rounded-md font-semibold uppercase tracking-wider transition-colors',
              size === 'sm' ? 'px-2 py-1 text-[9px]' : 'px-2.5 py-1.5 text-[10px]',
              active
                ? 'bg-carbon-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.08)]'
                : 'text-carbon-400 hover:bg-carbon-750 hover:text-carbon-200',
            )}
          >
            {opt.icon && <opt.icon size={12} className="inline -mt-px mr-1" />}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function IconButton({ icon: Icon, label, active, onClick, disabled, size = 15, className }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        'grid h-7 w-7 place-items-center rounded-md border transition-colors',
        disabled
          ? 'cursor-not-allowed border-carbon-750 text-carbon-600'
          : active
            ? 'border-f1-red/60 bg-f1-red/15 text-f1-red'
            : 'border-carbon-700 text-carbon-300 hover:border-carbon-600 hover:bg-carbon-750 hover:text-white',
        className,
      )}
    >
      <Icon size={size} />
    </button>
  );
}

export function Spinner({ size = 14, className }) {
  return (
    <span
      className={clsx('inline-block animate-spin-slow rounded-full border-2', className)}
      style={{
        width: size,
        height: size,
        borderColor: 'currentColor',
        borderTopColor: 'transparent',
      }}
    />
  );
}

export function Empty({ icon: Icon, title, hint, className }) {
  return (
    <div
      className={clsx(
        'flex h-full flex-col items-center justify-center gap-2 px-6 py-10 text-center',
        className,
      )}
    >
      {Icon && <Icon size={26} className="text-carbon-600" />}
      <p className="text-xs font-medium text-carbon-300">{title}</p>
      {hint && <p className="max-w-[38ch] text-[11px] leading-relaxed text-carbon-500">{hint}</p>}
    </div>
  );
}

export function Stat({ label, value, unit, accent, className }) {
  return (
    <div className={clsx('rounded-lg border border-carbon-700 bg-carbon-850 px-2.5 py-2', className)}>
      <div className="text-[9px] font-semibold uppercase tracking-[0.12em] text-carbon-500">
        {label}
      </div>
      <div className="mt-0.5 flex items-baseline gap-1">
        <span
          className="tabular font-mono text-[15px] font-semibold leading-none"
          style={{ color: accent ?? '#e6e9f0' }}
        >
          {value}
        </span>
        {unit && <span className="text-[9px] font-medium text-carbon-500">{unit}</span>}
      </div>
    </div>
  );
}

export function Bar({ value, max = 100, color = '#00e676', height = 5, className, track = '#21242f' }) {
  const pct = Math.max(0, Math.min(1, max ? value / max : 0));
  return (
    <div
      className={clsx('w-full overflow-hidden rounded-full', className)}
      style={{ height, background: track }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-100 ease-out"
        style={{ width: `${pct * 100}%`, background: color }}
      />
    </div>
  );
}

/**
 * Country marker. Regional-indicator flag emoji degrade to bare letters on
 * Windows, so we render the FIA-style three-letter code instead — consistent
 * everywhere and closer to how the broadcast graphics look anyway.
 */
export function CountryBadge({ code, size = 'md', className }) {
  const label = (code ?? '').toUpperCase() || '—';
  return (
    <span
      className={clsx(
        'inline-grid shrink-0 place-items-center rounded border border-carbon-600 bg-carbon-800 font-mono font-bold tracking-wider text-carbon-300',
        size === 'sm' ? 'h-4 px-1 text-[8px]' : 'h-5 px-1.5 text-[9px]',
        className,
      )}
      title={label}
    >
      {label}
    </span>
  );
}

export function Badge({ children, color = '#9aa1b4', bg, className, dot }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider',
        className,
      )}
      style={{ color, background: bg ?? `${color}1f` }}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </span>
  );
}
