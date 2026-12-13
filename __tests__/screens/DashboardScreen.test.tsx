import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import DashboardScreen, {emptyWeek} from '../../src/screens/DashboardScreen';
import {saludo} from '../../src/i18n';
import {dailyService, devotionalService} from '../../src/api/contentService';
import {makeDevotional, makeEntry, makeNav, makeProgress, pressAlertButton, setAuth, spyAlert} from '../helpers';

jest.mock('../../src/context/AuthContext', () => require('../helpers').authMock);
jest.mock('../../src/api/contentService');

const today = dailyService.today as jest.Mock;
const streak = dailyService.streak as jest.Mock;
const recent = devotionalService.recent as jest.Mock;

const week = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => ({d, day: '', done: i < 2, today: i === 2}));

let nav: ReturnType<typeof makeNav>;
let switchTab: jest.Mock;
let auth: any;

beforeEach(() => {
  jest.clearAllMocks();
  auth = setAuth();
  nav = makeNav();
  switchTab = jest.fn();
  today.mockResolvedValue({day: '2026-10-28', dayNumber: 1, entry: makeEntry(), progress: makeProgress()});
  streak.mockResolvedValue({
    streak: {current: 12, longest: 20, lastActiveDate: null, totalPrayers: 0, totalTasks: 0},
    week,
  });
  recent.mockResolvedValue([makeDevotional('d1'), makeDevotional('d2', {type: 'tarea'})]);
});

async function renderLoaded() {
  render(<DashboardScreen navigation={nav} switchTab={switchTab} />);
  await screen.findByTestId('dashboard-resource-d1');
}

test('pide today() ANTES que streak() (si no, la semana sale sin el día de hoy)', async () => {
  let resolveToday: (v: any) => void = () => {};
  today.mockReturnValue(new Promise(r => (resolveToday = r)));

  render(<DashboardScreen navigation={nav} switchTab={switchTab} />);
  await waitFor(() => expect(today).toHaveBeenCalled());
  expect(streak).not.toHaveBeenCalled();

  resolveToday({entry: makeEntry(), progress: makeProgress()});
  await waitFor(() => expect(streak).toHaveBeenCalled());
});

test('pinta racha, tarea del día y recursos', async () => {
  await renderLoaded();
  expect(screen.getByTestId('dashboard-streak-count')).toHaveTextContent('12 días de camino');
  expect(screen.getByTestId('dashboard-task-prompt')).toHaveTextContent('Escribe un recuerdo');
  expect(screen.getByText('Salmo 23:1 · Tarea')).toBeTruthy();
  expect(recent).toHaveBeenCalledWith(4);
});

test('antes de cargar usa la racha del usuario y muestra el esqueleto, no texto inventado', () => {
  today.mockReturnValue(new Promise(() => {}));
  render(<DashboardScreen navigation={nav} switchTab={switchTab} />);
  expect(screen.getByTestId('dashboard-streak-count')).toHaveTextContent('3 días de camino');
  expect(screen.queryByTestId('dashboard-task-prompt')).toBeNull();
  expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
});

test('al cargar desaparece el esqueleto', async () => {
  render(<DashboardScreen navigation={nav} switchTab={switchTab} />);
  expect(await screen.findByTestId('dashboard-task-prompt')).toBeTruthy();
  expect(screen.queryAllByTestId('skeleton')).toHaveLength(0);
});

test('la tarjeta de tarea lleva a Hoy, bajando a la estación de la tarea', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('dashboard-task'));
  expect(switchTab).toHaveBeenCalledWith('home', 'tarea');
});

test.each([
  ['dashboard-quick-hoy', () => expect(switchTab).toHaveBeenCalledWith('home')],
  ['dashboard-quick-chat', () => expect(switchTab).toHaveBeenCalledWith('chat')],
  ['dashboard-quick-racha', () => expect(nav.navigate).toHaveBeenCalledWith('Streak')],
  ['dashboard-streak', () => expect(nav.navigate).toHaveBeenCalledWith('Streak')],
  ['dashboard-see-all', () => expect(nav.navigate).toHaveBeenCalledWith('Devocionales')],
  ['dashboard-settings', () => expect(nav.navigate).toHaveBeenCalledWith('Settings')],
  ['dashboard-resource-d2', () => expect(nav.navigate).toHaveBeenCalledWith('Lesson', {devotionalId: 'd2'})],
])('%s navega a su destino', async (id, check) => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId(id));
  check();
});

describe('cerrar sesión', () => {
  let alert: jest.SpyInstance;
  beforeEach(() => (alert = spyAlert()));
  afterEach(() => alert.mockRestore());

  test('pide confirmación y no sale hasta confirmar', async () => {
    await renderLoaded();
    fireEvent.press(screen.getByTestId('dashboard-logout'));
    expect(alert).toHaveBeenCalledWith('¿Cerrar sesión?', expect.any(String), expect.any(Array));
    expect(auth.logout).not.toHaveBeenCalled();

    pressAlertButton(alert, 'Cerrar sesión');
    expect(auth.logout).toHaveBeenCalled();
  });

  test('cancelar no cierra la sesión', async () => {
    await renderLoaded();
    fireEvent.press(screen.getByTestId('dashboard-logout'));
    pressAlertButton(alert, 'Cancelar');
    expect(auth.logout).not.toHaveBeenCalled();
  });
});

test('sin conexión no revienta y no inventa la tarea', async () => {
  today.mockRejectedValue(new Error('offline'));
  render(<DashboardScreen navigation={nav} switchTab={switchTab} />);
  await waitFor(() => expect(today).toHaveBeenCalled());
  expect(screen.getByTestId('dashboard-task-prompt')).toHaveTextContent('');
  expect(screen.queryByTestId(/dashboard-resource-/)).toBeNull();
});

test('en inglés', async () => {
  setAuth({locale: 'en'});
  await renderLoaded();
  expect(screen.getByTestId('dashboard-streak-count')).toHaveTextContent('12 days of the path');
  expect(screen.getByTestId('dashboard-task-prompt')).toHaveTextContent('Write a memory');
  expect(screen.getByText(`${saludo('en')},\nAngelo.`)).toBeTruthy();
});

describe('emptyWeek', () => {
  test('7 días, ninguno hecho y exactamente uno es hoy', () => {
    const w = emptyWeek();
    expect(w).toHaveLength(7);
    expect(w.filter(d => d.done)).toHaveLength(0);
    expect(w.filter(d => d.today)).toHaveLength(1);
  });

  test('la semana empieza en lunes', () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 10, 1)); // domingo
    expect(emptyWeek()[6].today).toBe(true);
    jest.setSystemTime(new Date(2026, 10, 2)); // lunes
    expect(emptyWeek()[0].today).toBe(true);
    jest.useRealTimers();
  });
});
