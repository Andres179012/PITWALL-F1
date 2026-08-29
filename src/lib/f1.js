/** F1 domain constants: teams, tyres, flags, mini-sector codes. */

export const TEAM_COLORS = {
  'Red Bull Racing': '#3671C6',
  Ferrari: '#E8002D',
  Mercedes: '#27F4D2',
  McLaren: '#FF8000',
  'Aston Martin': '#229971',
  Alpine: '#FF87BC',
  'Alpine F1 Team': '#FF87BC',
  Williams: '#64C4FF',
  'RB': '#6692FF',
  'Racing Bulls': '#6692FF',
  'RB F1 Team': '#6692FF',
  AlphaTauri: '#5E8FAA',
  'Kick Sauber': '#52E252',
  'Stake F1 Team Kick Sauber': '#52E252',
  'Alfa Romeo': '#C92D4B',
  'Haas F1 Team': '#B6BABD',
  Audi: '#00505C',
  Cadillac: '#B59A6A',
};

export const DEFAULT_TEAM_COLOR = '#8b90a3';

export function teamColor(driver) {
  if (!driver) return DEFAULT_TEAM_COLOR;
  if (driver.team_colour) {
    const c = String(driver.team_colour).replace('#', '');
    if (/^[0-9a-f]{6}$/i.test(c)) return `#${c}`;
  }
  return TEAM_COLORS[driver.team_name] ?? DEFAULT_TEAM_COLOR;
}

export const COMPOUNDS = {
  SOFT: { label: 'S', color: '#e8002d', name: 'Blando' },
  MEDIUM: { label: 'M', color: '#ffd500', name: 'Medio' },
  HARD: { label: 'H', color: '#f0f0f0', name: 'Duro' },
  INTERMEDIATE: { label: 'I', color: '#3fbf3f', name: 'Intermedio' },
  WET: { label: 'W', color: '#2f7fdd', name: 'Lluvia' },
  TEST_UNKNOWN: { label: '?', color: '#8b90a3', name: 'Desconocido' },
  UNKNOWN: { label: '?', color: '#8b90a3', name: 'Desconocido' },
};

export const compoundInfo = (c) => COMPOUNDS[String(c || '').toUpperCase()] ?? COMPOUNDS.UNKNOWN;

/**
 * Mini-sector segment status codes used in `laps.segments_sector_N`.
 * Source: FIA timing feed conventions surfaced by OpenF1.
 */
export const SEGMENT_STATUS = {
  0: { color: 'transparent', label: 'sin dato' },
  2048: { color: '#3a3f4d', label: 'no marcado' },
  2049: { color: '#ffd54a', label: 'amarillo' },
  2050: { color: '#3a3f4d', label: '—' },
  2051: { color: '#00e676', label: 'verde' },
  2052: { color: '#00e676', label: 'verde' },
  2064: { color: '#b14eff', label: 'púrpura' },
  2068: { color: '#2f7fdd', label: 'pit lane' },
};

export const segmentColor = (code) => (SEGMENT_STATUS[code] ?? SEGMENT_STATUS[2048]).color;

/** Race-control flag → accent colour + label. */
export const FLAG_STYLES = {
  GREEN: { color: '#00e676', bg: 'rgba(0,230,118,.12)', label: 'VERDE' },
  YELLOW: { color: '#ffd54a', bg: 'rgba(255,213,74,.12)', label: 'AMARILLA' },
  'DOUBLE YELLOW': { color: '#ffb800', bg: 'rgba(255,184,0,.16)', label: 'DOBLE AMARILLA' },
  RED: { color: '#e10600', bg: 'rgba(225,6,0,.16)', label: 'ROJA' },
  BLUE: { color: '#3c8ef0', bg: 'rgba(60,142,240,.14)', label: 'AZUL' },
  CHEQUERED: { color: '#ffffff', bg: 'rgba(255,255,255,.12)', label: 'CUADROS' },
  BLACK: { color: '#111111', bg: 'rgba(255,255,255,.10)', label: 'NEGRA' },
  'BLACK AND WHITE': { color: '#dddddd', bg: 'rgba(255,255,255,.10)', label: 'BLANCA Y NEGRA' },
  'BLACK AND ORANGE': { color: '#ff8000', bg: 'rgba(255,128,0,.14)', label: 'NEGRA Y NARANJA' },
  CLEAR: { color: '#9aa1b4', bg: 'rgba(154,161,180,.10)', label: 'DESPEJADO' },
};

export const flagStyle = (flag) =>
  FLAG_STYLES[String(flag || '').toUpperCase()] ?? { color: '#9aa1b4', bg: 'rgba(154,161,180,.08)', label: flag || '' };

/** Track status derived from race-control messages. */
export const TRACK_STATUS = {
  CLEAR: { label: 'PISTA LIBRE', color: '#00e676', bg: '#0d2a1a' },
  YELLOW: { label: 'BANDERA AMARILLA', color: '#ffd54a', bg: '#2e2708' },
  DOUBLE_YELLOW: { label: 'DOBLE AMARILLA', color: '#ffb800', bg: '#332600' },
  SC: { label: 'SAFETY CAR', color: '#ffd54a', bg: '#332a05' },
  VSC: { label: 'VIRTUAL SAFETY CAR', color: '#ffd54a', bg: '#2b2408' },
  RED: { label: 'BANDERA ROJA', color: '#ff4d47', bg: '#33090a' },
  CHEQUERED: { label: 'BANDERA A CUADROS', color: '#ffffff', bg: '#1a1a20' },
};

export const SESSION_TYPE_LABEL = {
  Practice: 'Libres',
  Qualifying: 'Clasificación',
  Race: 'Carrera',
};

export function sessionLabel(session) {
  if (!session) return '';
  return session.session_name || session.session_type || '';
}

/** DRS codes from `car_data.drs`. 10/12/14 = active, 8 = eligible. */
export function drsState(code) {
  if (code == null) return { active: false, eligible: false, label: '—' };
  if ([10, 12, 14].includes(code)) return { active: true, eligible: true, label: 'DRS' };
  if (code === 8) return { active: false, eligible: true, label: 'DRS' };
  return { active: false, eligible: false, label: 'DRS' };
}

export const GEAR_LABEL = (n) => (n == null ? '—' : n === 0 ? 'N' : String(n));
