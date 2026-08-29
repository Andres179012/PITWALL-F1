import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import {
  Crosshair,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  Radio,
  Route,
  Tag,
} from 'lucide-react';
import { clock } from '../lib/clock';
import { locationTrail, sampleCar, sampleLocation } from '../lib/series';
import { computeBounds, padBounds } from '../lib/track';
import { teamColor } from '../lib/f1';
import { useAppStore } from '../store/useAppStore';
import { IconButton } from './ui';

const TRAIL_MS = 2600;
const CAR_R = 12; // px
const OFF_FEED_MS = 25_000;

export default function TrackMap({
  geometry,
  locations,
  carSeries,
  drivers,
  driversByNumber,
  focusedDriver,
  selectedDrivers,
  onFocusDriver,
  options,
  loading,
  circuitName,
  statusColor,
}) {
  const wrapRef = useRef(null);
  const svgRef = useRef(null);
  const layerRef = useRef(null);
  const markers = useRef(new Map());
  const trails = useRef(new Map());
  const projection = useRef({ scale: 1, tx: 0, ty: 0 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState({ zoom: 1, cx: 0, cy: 0, initialised: false });
  const drag = useRef(null);

  /* ---------- bounds: outline, grown to include anything off the ribbon ---------- */
  const growth = useRef(null);
  const base = useMemo(() => {
    const outline = geometry?.bounds ?? null;
    const observed = growth.current;
    if (!outline && !observed) return null;
    if (!observed) return padBounds(outline, 0.09);
    const merged = {
      minX: Math.min(outline?.minX ?? Infinity, observed.minX),
      maxX: Math.max(outline?.maxX ?? -Infinity, observed.maxX),
      minY: Math.min(outline?.minY ?? Infinity, observed.minY),
      maxY: Math.max(outline?.maxY ?? -Infinity, observed.maxY),
    };
    merged.width = merged.maxX - merged.minX || 1;
    merged.height = merged.maxY - merged.minY || 1;
    return padBounds(merged, 0.09);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geometry, view.initialised, size.w]);

  /* ---------- element size ---------- */
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: Math.round(width), h: Math.round(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* ---------- centre the view once the outline is known ---------- */
  useEffect(() => {
    if (!base || view.initialised) return;
    setView({
      zoom: 1,
      cx: base.minX + base.width / 2,
      cy: base.minY + base.height / 2,
      initialised: true,
    });
  }, [base, view.initialised]);

  const viewBox = useMemo(() => {
    if (!base) return { x: 0, y: 0, w: 100, h: 100 };
    const w = base.width / view.zoom;
    const h = base.height / view.zoom;
    const cx = view.initialised ? view.cx : base.minX + base.width / 2;
    const cy = view.initialised ? view.cy : base.minY + base.height / 2;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }, [base, view]);

  // Mirror the SVG's `xMidYMid meet` mapping so the HTML car layer lines up.
  useEffect(() => {
    const { w: pw, h: ph } = size;
    if (!pw || !ph) return;
    const scale = Math.min(pw / viewBox.w, ph / viewBox.h);
    projection.current = {
      scale,
      tx: (pw - viewBox.w * scale) / 2 - viewBox.x * scale,
      ty: (ph - viewBox.h * scale) / 2 - viewBox.y * scale,
    };
  }, [size, viewBox]);

  /* ---------- animation loop ---------- */
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const focusRef = useRef(focusedDriver);
  focusRef.current = focusedDriver;
  const locRef = useRef(locations);
  locRef.current = locations;
  const carRef = useRef(carSeries);
  carRef.current = carSeries;
  const followRef = useRef(null);

  useEffect(() => {
    let frame = 0;
    const unsub = clock.subscribe((t) => {
      frame += 1;
      const { scale, tx, ty } = projection.current;
      const opts = optionsRef.current;
      const locs = locRef.current;
      if (!locs) return;

      let grew = null;
      let followPoint = null;

      for (const [num, node] of markers.current) {
        const series = locs.get(num);
        const sample = series ? sampleLocation(series, t) : null;
        if (!sample) {
          if (node.style.opacity !== '0') node.style.opacity = '0';
          continue;
        }

        const sx = sample.x;
        const sy = -sample.y; // telemetry Y grows north, screen Y grows down
        const px = sx * scale + tx;
        const py = sy * scale + ty;

        const stale = sample.age > OFF_FEED_MS;
        node.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
        node.style.opacity = stale ? '0.14' : '1';
        node.style.zIndex = num === focusRef.current ? '30' : stale ? '1' : '10';

        if (num === focusRef.current) followPoint = [sx, sy];

        // Track the real extent of car positions so the pit lane fits in view.
        if (!grew) grew = { minX: sx, maxX: sx, minY: sy, maxY: sy };
        else {
          if (sx < grew.minX) grew.minX = sx;
          if (sx > grew.maxX) grew.maxX = sx;
          if (sy < grew.minY) grew.minY = sy;
          if (sy > grew.maxY) grew.maxY = sy;
        }

        const drsNode = node.querySelector('[data-drs]');
        if (drsNode) {
          const car = carRef.current?.get(num);
          const tel = car ? sampleCar(car, t) : null;
          const active = tel && [10, 12, 14].includes(tel.drs);
          drsNode.style.opacity = active ? '1' : '0';
        }
      }

      // Trails refresh at ~20 Hz; they are visual sugar, not positional truth.
      if (opts.trails && frame % 3 === 0) {
        for (const [num, path] of trails.current) {
          const series = locs.get(num);
          if (!series) continue;
          const pts = locationTrail(series, t, TRAIL_MS);
          if (pts.length < 2) {
            path.setAttribute('d', '');
            continue;
          }
          let d = '';
          for (let i = 0; i < pts.length; i += 1) {
            d += `${i === 0 ? 'M' : 'L'}${pts[i][0].toFixed(0)} ${(-pts[i][1]).toFixed(0)}`;
          }
          path.setAttribute('d', d);
        }
      }

      if (grew) {
        const prev = growth.current;
        if (
          !prev ||
          grew.minX < prev.minX - 40 ||
          grew.maxX > prev.maxX + 40 ||
          grew.minY < prev.minY - 40 ||
          grew.maxY > prev.maxY + 40
        ) {
          growth.current = prev
            ? {
                minX: Math.min(prev.minX, grew.minX),
                maxX: Math.max(prev.maxX, grew.maxX),
                minY: Math.min(prev.minY, grew.minY),
                maxY: Math.max(prev.maxY, grew.maxY),
              }
            : grew;
        }
      }

      followRef.current = followPoint;
    });
    return unsub;
  }, []);

  /* ---------- follow mode ---------- */
  useEffect(() => {
    if (!options.followFocus || focusedDriver == null) return undefined;
    const id = setInterval(() => {
      const p = followRef.current;
      if (!p) return;
      setView((v) => (v.initialised ? { ...v, cx: p[0], cy: p[1] } : v));
    }, 120);
    return () => clearInterval(id);
  }, [options.followFocus, focusedDriver]);

  /* ---------- interaction ---------- */
  const zoomBy = useCallback(
    (factor, anchor) => {
      setView((v) => {
        if (!v.initialised || !base) return v;
        const zoom = Math.max(1, Math.min(14, v.zoom * factor));
        if (!anchor) return { ...v, zoom };
        // Keep the point under the cursor fixed while zooming.
        const { scale, tx, ty } = projection.current;
        const wx = (anchor.x - tx) / scale;
        const wy = (anchor.y - ty) / scale;
        const k = v.zoom / zoom;
        return { ...v, zoom, cx: wx + (v.cx - wx) * k, cy: wy + (v.cy - wy) * k };
      });
    },
    [base],
  );

  const onWheel = useCallback(
    (e) => {
      e.preventDefault();
      const rect = wrapRef.current.getBoundingClientRect();
      zoomBy(e.deltaY < 0 ? 1.18 : 1 / 1.18, {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    },
    [zoomBy],
  );

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const { scale } = projection.current;
    setView((v) => ({
      ...v,
      cx: drag.current.cx - (e.clientX - drag.current.x) / scale,
      cy: drag.current.cy - (e.clientY - drag.current.y) / scale,
    }));
  };
  const onPointerUp = (e) => {
    drag.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const resetView = () =>
    base &&
    setView({
      zoom: 1,
      cx: base.minX + base.width / 2,
      cy: base.minY + base.height / 2,
      initialised: true,
    });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onWheel]);

  const setMarkerRef = useCallback((num) => (node) => {
    if (node) markers.current.set(num, node);
    else markers.current.delete(num);
  }, []);

  const setTrailRef = useCallback((num) => (node) => {
    if (node) trails.current.set(num, node);
    else trails.current.delete(num);
  }, []);

  const highlight = useMemo(
    () => new Set([focusedDriver, ...(selectedDrivers ?? [])].filter((n) => n != null)),
    [focusedDriver, selectedDrivers],
  );

  const trackWidth = base ? Math.max(base.width, base.height) * 0.016 : 40;

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-xl border border-carbon-700 bg-carbon-900">
      <div
        ref={wrapRef}
        className={clsx(
          'relative min-h-0 flex-1 touch-none select-none',
          options.grid && 'grid-bg',
          drag.current ? 'cursor-grabbing' : 'cursor-grab',
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <svg
          ref={svgRef}
          className="absolute inset-0 h-full w-full"
          viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <linearGradient id="tm-asphalt" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2a2e3b" />
              <stop offset="100%" stopColor="#1b1e28" />
            </linearGradient>
            <filter id="tm-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation={trackWidth * 0.55} result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {geometry?.path && (
            <g>
              {/* Kerb halo */}
              <path
                d={geometry.path}
                fill="none"
                stroke={statusColor ?? '#3a3f4d'}
                strokeOpacity="0.16"
                strokeWidth={trackWidth * 1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Asphalt */}
              <path
                d={geometry.path}
                fill="none"
                stroke="url(#tm-asphalt)"
                strokeWidth={trackWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Racing line */}
              <path
                d={geometry.path}
                fill="none"
                stroke="#4b5164"
                strokeWidth={trackWidth * 0.06}
                strokeDasharray={`${trackWidth * 0.7} ${trackWidth * 0.7}`}
                strokeLinecap="round"
              />
              {geometry.startFinish && (
                <g
                  transform={`translate(${geometry.startFinish[0]} ${geometry.startFinish[1]}) rotate(${
                    (geometry.startAngle * 180) / Math.PI
                  })`}
                >
                  <rect
                    x={-trackWidth * 0.09}
                    y={-trackWidth * 0.62}
                    width={trackWidth * 0.18}
                    height={trackWidth * 1.24}
                    fill="#ffffff"
                    opacity="0.9"
                  />
                  <rect
                    x={-trackWidth * 0.09}
                    y={-trackWidth * 0.62}
                    width={trackWidth * 0.18}
                    height={trackWidth * 0.31}
                    fill="#111318"
                  />
                  <rect
                    x={-trackWidth * 0.09}
                    y={trackWidth * 0.0}
                    width={trackWidth * 0.18}
                    height={trackWidth * 0.31}
                    fill="#111318"
                  />
                </g>
              )}
            </g>
          )}

          {options.trails && (
            <g>
              {drivers.map((d) => {
                const num = d.driver_number;
                const color = teamColor(d);
                const strong = highlight.size === 0 || highlight.has(num);
                return (
                  <path
                    key={num}
                    ref={setTrailRef(num)}
                    fill="none"
                    stroke={color}
                    strokeOpacity={strong ? 0.85 : 0.18}
                    strokeWidth={trackWidth * (strong ? 0.34 : 0.2)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter={highlight.has(num) ? 'url(#tm-glow)' : undefined}
                  />
                );
              })}
            </g>
          )}
        </svg>

        {/* Car layer — HTML so labels stay crisp and sized in pixels */}
        <div ref={layerRef} className="pointer-events-none absolute inset-0">
          {drivers.map((d) => {
            const num = d.driver_number;
            const color = teamColor(d);
            const dim = highlight.size > 0 && !highlight.has(num);
            return (
              <CarMarker
                key={num}
                ref={setMarkerRef(num)}
                driver={d}
                color={color}
                dim={dim}
                focused={focusedDriver === num}
                showLabel={options.labels}
                onClick={() => onFocusDriver?.(num)}
              />
            );
          })}
        </div>

        {/* Overlays */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-carbon-400">
            {circuitName}
          </span>
          {loading && (
            <span className="flex items-center gap-1.5 text-[10px] text-carbon-500">
              <Loader2 size={11} className="animate-spin-slow" /> cargando telemetría…
            </span>
          )}
          {!geometry && !loading && (
            <span className="text-[10px] text-carbon-500">trazado no disponible aún</span>
          )}
        </div>

        <div className="absolute right-3 top-3 flex flex-col gap-1.5">
          <IconButton icon={Plus} label="Acercar" onClick={() => zoomBy(1.3)} />
          <IconButton icon={Minus} label="Alejar" onClick={() => zoomBy(1 / 1.3)} />
          <IconButton icon={Maximize2} label="Ajustar" onClick={resetView} />
        </div>
      </div>

      <MapToolbar options={options} zoom={view.zoom} />
    </div>
  );
}

const MapToolbar = memo(function MapToolbar({ options, zoom }) {
  const setOption = useAppStore((s) => s.setOption);
  const toggles = [
    { key: 'trails', icon: Route, label: 'Estelas' },
    { key: 'labels', icon: Tag, label: 'Etiquetas' },
    { key: 'followFocus', icon: Crosshair, label: 'Seguir piloto' },
    { key: 'grid', icon: Radio, label: 'Rejilla' },
  ];
  return (
    <div className="flex shrink-0 items-center gap-1.5 border-t border-carbon-700 bg-carbon-850 px-3 py-2">
      {toggles.map((tgl) => (
        <button
          key={tgl.key}
          type="button"
          onClick={() => setOption(tgl.key, !options[tgl.key])}
          className={clsx(
            'flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider transition-colors',
            options[tgl.key]
              ? 'border-carbon-600 bg-carbon-700 text-white'
              : 'border-carbon-750 text-carbon-500 hover:text-carbon-300',
          )}
        >
          <tgl.icon size={11} />
          {tgl.label}
        </button>
      ))}
      <span className="ml-auto font-mono text-[10px] text-carbon-500">{zoom.toFixed(1)}×</span>
    </div>
  );
});

const CarMarker = memo(
  forwardRef(function CarMarker({ driver, color, dim, focused, showLabel, onClick }, ref) {
    return (
      <div
        ref={ref}
        className="pointer-events-auto absolute left-0 top-0 cursor-pointer will-change-transform"
        style={{ opacity: 0 }}
        onClick={onClick}
      >
        <div className="relative flex flex-col items-center">
          <div
            data-drs
            className="absolute rounded-full transition-opacity"
            style={{
              width: CAR_R * 2 + 10,
              height: CAR_R * 2 + 10,
              opacity: 0,
              border: '2px solid #00e676',
              boxShadow: '0 0 10px rgba(0,230,118,.7)',
            }}
          />
          <div
            className="grid place-items-center rounded-full font-mono font-bold text-white transition-[box-shadow]"
            style={{
              width: CAR_R * 2,
              height: CAR_R * 2,
              fontSize: 10,
              background: color,
              opacity: dim ? 0.45 : 1,
              border: focused ? '2px solid #fff' : '1.5px solid rgba(0,0,0,.55)',
              boxShadow: focused
                ? `0 0 0 3px ${color}55, 0 2px 8px rgba(0,0,0,.6)`
                : '0 1px 4px rgba(0,0,0,.5)',
            }}
          >
            {driver.driver_number}
          </div>
          {showLabel && (
            <span
              className="mt-0.5 rounded px-1 font-mono text-[9px] font-bold leading-tight tracking-wide"
              style={{
                background: 'rgba(8,9,13,.8)',
                color: dim ? '#6b7185' : '#e6e9f0',
              }}
            >
              {driver.name_acronym}
            </span>
          )}
        </div>
      </div>
    );
  }),
);
