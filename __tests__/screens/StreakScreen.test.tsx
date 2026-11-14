import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import StreakScreen from '../../src/screens/StreakScreen';
import {dailyService, devotionalService} from '../../src/api/contentService';
import {makeDevotional, makeNav, setAuth} from '../helpers';

jest.mock('../../src/context/AuthContext', () => require('../helpers').authMock);
jest.mock('../../src/api/contentService');

const streak = dailyService.streak as jest.Mock;
const recent = devotionalService.recent as jest.Mock;
let nav: ReturnType<typeof makeNav>;

beforeEach(() => {
  jest.clearAllMocks();
  setAuth();
  nav = makeNav();
  streak.mockResolvedValue({
    streak: {current: 9, longest: 15, lastActiveDate: null, totalPrayers: 21, totalTasks: 6},
    week: [],
  });
  recent.mockResolvedValue([makeDevotional('a'), makeDevotional('b'), makeDevotional('c')]);
});

async function renderLoaded() {
  render(<StreakScreen navigation={nav} />);
  await screen.findByTestId('streak-devotional-a');
}

test('muestra racha y totales del backend', async () => {
  await renderLoaded();
  expect(screen.getByTestId('streak-count')).toHaveTextContent('9');
  expect(screen.getByText('9 días caminando con Él.')).toBeTruthy();
  expect(screen.getByText('21')).toBeTruthy();
  expect(screen.getByText('6')).toBeTruthy();
  expect(recent).toHaveBeenCalledWith(3);
});

test('antes de cargar usa la racha guardada del usuario', () => {
  streak.mockReturnValue(new Promise(() => {}));
  render(<StreakScreen navigation={nav} />);
  expect(screen.getByTestId('streak-count')).toHaveTextContent('3');
});

test('etiqueta los devocionales anteriores: Ayer, Hace 2d, Hace 3d', async () => {
  await renderLoaded();
  expect(screen.getByText('Ayer')).toBeTruthy();
  expect(screen.getByText('Hace 2d')).toBeTruthy();
  expect(screen.getByText('Hace 3d')).toBeTruthy();
});

test('navegación', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('streak-devotional-b'));
  expect(nav.navigate).toHaveBeenCalledWith('Lesson', {devotionalId: 'b'});
  fireEvent.press(screen.getByTestId('streak-see-all'));
  expect(nav.navigate).toHaveBeenCalledWith('Devocionales');
  fireEvent.press(screen.getByTestId('streak-back'));
  expect(nav.goBack).toHaveBeenCalled();
});

test('sin usuario ni conexión muestra 0', async () => {
  setAuth({user: null});
  streak.mockRejectedValue(new Error('offline'));
  render(<StreakScreen navigation={nav} />);
  await waitFor(() => expect(streak).toHaveBeenCalled());
  expect(screen.getByTestId('streak-count')).toHaveTextContent('0');
});
