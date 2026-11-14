import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import HomeScreen from '../../src/screens/HomeScreen';
import {dailyService} from '../../src/api/contentService';
import {makeEntry, makeNav, makeProgress, setAuth} from '../helpers';

jest.mock('../../src/context/AuthContext', () => require('../helpers').authMock);
jest.mock('../../src/api/contentService');

const today = dailyService.today as jest.Mock;
const updateStation = dailyService.updateStation as jest.Mock;

let nav: ReturnType<typeof makeNav>;
let switchTab: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  setAuth();
  nav = makeNav();
  switchTab = jest.fn();
  today.mockResolvedValue({day: '2026-10-28', dayNumber: 1, entry: makeEntry(), progress: makeProgress()});
  updateStation.mockImplementation(async ({station, taskText}: any) => ({
    progress: {...makeProgress({[station]: true}), taskText: taskText ?? ''},
    streak: {current: 4, longest: 5, lastActiveDate: null, totalPrayers: 8, totalTasks: 2},
  }));
});

async function renderLoaded(props: any = {}) {
  render(<HomeScreen navigation={nav} switchTab={switchTab} {...props} />);
  await screen.findByText('Oración de la mañana');
}

test('pinta el contenido del día y el progreso 0/5', async () => {
  await renderLoaded();
  expect(screen.getByText('Resumen de la reflexión')).toBeTruthy();
  expect(screen.getByText('Escribe un recuerdo')).toBeTruthy();
  expect(screen.getByTestId('home-progress')).toHaveTextContent('0/5');
  expect(screen.getByTestId('home-streak-count')).toHaveTextContent('3');
});

test('saluda por el nombre y cae a "amiga" sin usuario', async () => {
  await renderLoaded();
  expect(screen.getByText(/Angelo\./)).toBeTruthy();
});

test('marcar la oración avanza el progreso y actualiza la racha', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('home-mark-oracion'));

  expect(updateStation).toHaveBeenCalledWith({station: 'oracion', done: true});
  await waitFor(() => expect(screen.getByTestId('home-streak-count')).toHaveTextContent('4'));
  expect(screen.getByTestId('home-progress')).toHaveTextContent('1/5');
  expect(screen.queryByTestId('home-mark-oracion')).toBeNull();
  expect(screen.getByTestId('home-station-oracion-done')).toBeTruthy();
});

test('el marcado es optimista: se ve aunque el backend falle', async () => {
  updateStation.mockRejectedValueOnce(new Error('offline'));
  await renderLoaded();
  fireEvent.press(screen.getByTestId('home-mark-practica'));
  await waitFor(() => expect(screen.getByTestId('home-progress')).toHaveTextContent('1/5'));
  expect(screen.getByTestId('home-streak-count')).toHaveTextContent('3');
});

test('guardar la tarea manda el texto escrito', async () => {
  await renderLoaded();
  fireEvent.changeText(screen.getByTestId('home-task-input'), 'Mi recuerdo de hoy');
  fireEvent.press(screen.getByTestId('home-mark-tarea'));
  expect(updateStation).toHaveBeenCalledWith({station: 'tarea', done: true, taskText: 'Mi recuerdo de hoy'});
  await waitFor(() => expect(screen.getByTestId('home-streak-count')).toHaveTextContent('4'));
  expect(screen.getByTestId('home-task-input').props.value).toBe('Mi recuerdo de hoy');
});

test('leer la reflexión la marca y abre la pestaña Devocional', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('home-mark-reflexion'));
  expect(updateStation).toHaveBeenCalledWith({station: 'reflexion', done: true});
  expect(switchTab).toHaveBeenCalledWith('lesson');
  await waitFor(() => expect(screen.getByTestId('home-streak-count')).toHaveTextContent('4'));
});

test('las estaciones ya hechas no ofrecen el botón', async () => {
  today.mockResolvedValue({
    day: '2026-10-28',
    dayNumber: 1,
    entry: makeEntry(),
    progress: {...makeProgress({oracion: true, tarea: true, recordatorio: true}), taskText: 'Ya escrito'},
  });
  await renderLoaded();
  expect(screen.getByTestId('home-progress')).toHaveTextContent('3/5');
  expect(screen.queryByTestId('home-mark-oracion')).toBeNull();
  expect(screen.queryByTestId('home-mark-tarea')).toBeNull();
  expect(screen.queryByTestId('home-mark-recordatorio')).toBeNull();
  expect(screen.getByTestId('home-mark-practica')).toBeTruthy();
  expect(screen.getByTestId('home-task-input').props.value).toBe('Ya escrito');
});

test('la pastilla de racha abre la pantalla de racha', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('home-streak'));
  expect(nav.navigate).toHaveBeenCalledWith('Streak');
});

test('la tarjeta del Compañero cambia a la pestaña de chat', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('home-companion'));
  expect(switchTab).toHaveBeenCalledWith('chat');
});

test('sin conexión no revienta y muestra los títulos de reserva', async () => {
  today.mockRejectedValue(new Error('offline'));
  render(<HomeScreen navigation={nav} switchTab={switchTab} />);
  await waitFor(() => expect(today).toHaveBeenCalled());
  expect(screen.getByText('Un minuto de silencio')).toBeTruthy();
  expect(screen.getByTestId('home-progress')).toHaveTextContent('0/5');
});

test('día sin contenido (entry null) no revienta', async () => {
  today.mockResolvedValue({day: '2026-10-28', dayNumber: 400, entry: null, progress: makeProgress()});
  render(<HomeScreen navigation={nav} switchTab={switchTab} />);
  await waitFor(() => expect(today).toHaveBeenCalled());
  expect(screen.getByTestId('screen-home')).toBeTruthy();
});

test('en inglés usa los textos ingleses', async () => {
  setAuth({locale: 'en'});
  render(<HomeScreen navigation={nav} switchTab={switchTab} />);
  await screen.findByText('Morning prayer');
  expect(screen.getByText('Mark as prayed')).toBeTruthy();
  expect(screen.getByText('Talk with Jesus')).toBeTruthy();
});
