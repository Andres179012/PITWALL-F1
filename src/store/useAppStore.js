import { create } from 'zustand';

const PERSIST_KEY = 'pitwall.prefs.v1';

function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PERSIST_KEY) || '{}');
  } catch {
    return {};
  }
}

const prefs = loadPrefs();

export const MAX_TELEMETRY_DRIVERS = 4;

export const useAppStore = create((set, get) => ({
  /* -------- session selection -------- */
  year: prefs.year ?? new Date().getFullYear(),
  meetingKey: null,
  sessionKey: null,
  session: null,
  meeting: null,
  isLive: false,

  setYear: (year) => set({ year, meetingKey: null }),
  setMeeting: (meeting) => set({ meeting, meetingKey: meeting?.meeting_key ?? null }),

  selectSession: (session, { live = false, meeting = null } = {}) =>
    set((s) => ({
      session,
      sessionKey: session?.session_key ?? null,
      meeting: meeting ?? s.meeting,
      meetingKey: meeting?.meeting_key ?? session?.meeting_key ?? s.meetingKey,
      year: session?.year ?? s.year,
      isLive: live,
      focusedDriver: null,
      selectedDrivers: [],
    })),

  setIsLive: (isLive) => set({ isLive }),

  /* -------- driver selection -------- */
  focusedDriver: null,
  selectedDrivers: [],

  setFocusedDriver: (n) => set((s) => ({ focusedDriver: s.focusedDriver === n ? null : n })),

  toggleTelemetryDriver: (n) =>
    set((s) => {
      const has = s.selectedDrivers.includes(n);
      if (has) return { selectedDrivers: s.selectedDrivers.filter((d) => d !== n) };
      const next = [...s.selectedDrivers, n];
      return { selectedDrivers: next.slice(-MAX_TELEMETRY_DRIVERS) };
    }),

  setTelemetryDrivers: (list) => set({ selectedDrivers: list.slice(0, MAX_TELEMETRY_DRIVERS) }),

  /* -------- layout -------- */
  tab: 'track',
  setTab: (tab) => set({ tab }),
  sidePanel: prefs.sidePanel ?? 'control',
  setSidePanel: (sidePanel) => {
    set({ sidePanel });
    persist(get);
  },
  towerOpen: true,
  toggleTower: () => set((s) => ({ towerOpen: !s.towerOpen })),
  lapChartView: 'pace',
  setLapChartView: (lapChartView) => set({ lapChartView }),

  /* -------- map options -------- */
  options: {
    trails: prefs.options?.trails ?? true,
    labels: prefs.options?.labels ?? true,
    followFocus: prefs.options?.followFocus ?? false,
    speedTint: prefs.options?.speedTint ?? false,
    showPitLane: prefs.options?.showPitLane ?? true,
    grid: prefs.options?.grid ?? true,
  },
  setOption: (key, value) => {
    set((s) => ({ options: { ...s.options, [key]: value } }));
    persist(get);
  },

  /* -------- status -------- */
  error: null,
  setError: (error) => set({ error }),
}));

function persist(get) {
  try {
    const { year, options, sidePanel } = get();
    localStorage.setItem(PERSIST_KEY, JSON.stringify({ year, options, sidePanel }));
  } catch {
    /* ignore */
  }
}

/* Stable selectors (avoid re-render churn) */
export const selectSessionKey = (s) => s.sessionKey;
export const selectFocused = (s) => s.focusedDriver;
