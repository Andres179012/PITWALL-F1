import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { CalendarDays, Loader2, Radio, Search, X } from 'lucide-react';
import { availableYears, useMeetings, useSessions } from '../hooks/useCatalog';
import { formatDateLabel } from '../lib/format';
import { CountryBadge, Empty, Spinner } from './ui';

const TYPE_ACCENT = {
  Race: 'text-f1-red',
  Qualifying: 'text-f1-amber',
  Practice: 'text-carbon-300',
};

export default function SessionBrowser({
  open,
  onClose,
  year,
  onYearChange,
  activeSessionKey,
  onPick,
  liveSession,
  liveIsRunning,
}) {
  const [query, setQuery] = useState('');
  const [meeting, setMeeting] = useState(null);
  const { data: meetings, loading: loadingMeetings } = useMeetings(open ? year : null);
  const { data: sessions, loading: loadingSessions } = useSessions(meeting?.meeting_key);

  useEffect(() => {
    if (!open) return;
    setMeeting(null);
    setQuery('');
  }, [open, year]);

  // Default to the most recent meeting so the panel is never empty.
  useEffect(() => {
    if (!meeting && meetings.length) {
      const now = Date.now();
      const past = meetings.filter((m) => Date.parse(m.date_start) <= now);
      setMeeting(past.length ? past[past.length - 1] : meetings[0]);
    }
  }, [meetings, meeting]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return meetings;
    return meetings.filter((m) =>
      [m.meeting_name, m.country_name, m.location, m.circuit_short_name]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q)),
    );
  }, [meetings, query]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex h-[min(680px,90vh)] w-[min(1040px,95vw)] flex-col overflow-hidden rounded-2xl border border-carbon-700 bg-carbon-900 shadow-2xl">
        <header className="flex shrink-0 items-center gap-3 border-b border-carbon-700 px-4 py-3">
          <CalendarDays size={16} className="text-f1-red" />
          <h2 className="text-sm font-semibold tracking-wide text-white">Explorador de sesiones</h2>
          <div className="relative ml-4 flex-1 max-w-xs">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-carbon-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar circuito o país…"
              className="w-full rounded-lg border border-carbon-700 bg-carbon-850 py-1.5 pl-8 pr-3 text-xs text-carbon-100 outline-none placeholder:text-carbon-600 focus:border-carbon-500"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto grid h-8 w-8 place-items-center rounded-lg text-carbon-400 hover:bg-carbon-800 hover:text-white"
          >
            <X size={16} />
          </button>
        </header>

        {liveSession && liveIsRunning && (
          <button
            type="button"
            onClick={() => onPick(liveSession, { live: true })}
            className="flex shrink-0 items-center gap-3 border-b border-carbon-700 bg-f1-red/10 px-4 py-2.5 text-left transition-colors hover:bg-f1-red/15"
          >
            <Radio size={14} className="animate-live text-f1-red" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">
                {liveSession.meeting_key ? `${liveSession.location} · ` : ''}
                {liveSession.session_name}
              </p>
              <p className="text-[10px] text-carbon-400">
                Sesión en curso — entra en directo con la telemetría en tiempo real
              </p>
            </div>
            <span className="ml-auto rounded-md bg-f1-red px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
              En vivo
            </span>
          </button>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-[92px_1fr_300px]">
          <nav className="min-h-0 overflow-y-auto border-r border-carbon-700 bg-carbon-850 py-2">
            {availableYears().map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => onYearChange(y)}
                className={clsx(
                  'block w-full px-3 py-2 text-left font-mono text-xs font-semibold transition-colors',
                  y === year
                    ? 'border-l-2 border-f1-red bg-carbon-800 text-white'
                    : 'border-l-2 border-transparent text-carbon-400 hover:bg-carbon-800 hover:text-carbon-200',
                )}
              >
                {y}
              </button>
            ))}
          </nav>

          <div className="min-h-0 overflow-y-auto">
            {loadingMeetings ? (
              <div className="flex h-full items-center justify-center gap-2 text-xs text-carbon-500">
                <Spinner /> Cargando calendario…
              </div>
            ) : filtered.length === 0 ? (
              <Empty icon={CalendarDays} title="Sin resultados" hint="Prueba con otro año o término." />
            ) : (
              <ul className="divide-y divide-carbon-800">
                {filtered.map((m) => (
                  <li key={m.meeting_key}>
                    <button
                      type="button"
                      onClick={() => setMeeting(m)}
                      className={clsx(
                        'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors',
                        meeting?.meeting_key === m.meeting_key
                          ? 'bg-carbon-800'
                          : 'hover:bg-carbon-850',
                      )}
                    >
                      <CountryBadge code={m.country_code} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-carbon-100">
                          {m.meeting_name}
                        </p>
                        <p className="truncate text-[10px] text-carbon-500">
                          {m.circuit_short_name} · {m.location}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-carbon-500">
                        {formatDateLabel(m.date_start)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="min-h-0 overflow-y-auto border-l border-carbon-700 bg-carbon-850">
            <p className="sticky top-0 z-10 border-b border-carbon-700 bg-carbon-850 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-carbon-500">
              Sesiones
            </p>
            {loadingSessions ? (
              <div className="flex items-center gap-2 px-3 py-4 text-xs text-carbon-500">
                <Loader2 size={13} className="animate-spin-slow" /> Cargando…
              </div>
            ) : sessions.length === 0 ? (
              <p className="px-3 py-4 text-xs text-carbon-600">Selecciona un Gran Premio.</p>
            ) : (
              <ul className="p-2">
                {sessions.map((s) => {
                  const active = s.session_key === activeSessionKey;
                  return (
                    <li key={s.session_key}>
                      <button
                        type="button"
                        onClick={() => onPick(s, { meeting })}
                        className={clsx(
                          'mb-1 w-full rounded-lg border px-3 py-2 text-left transition-colors',
                          active
                            ? 'border-f1-red/60 bg-f1-red/10'
                            : 'border-carbon-700 hover:border-carbon-600 hover:bg-carbon-800',
                        )}
                      >
                        <p
                          className={clsx(
                            'text-xs font-semibold',
                            TYPE_ACCENT[s.session_type] ?? 'text-carbon-200',
                          )}
                        >
                          {s.session_name}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-carbon-500">
                          {formatDateLabel(s.date_start)} ·{' '}
                          {new Date(s.date_start).toLocaleTimeString('es-ES', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
