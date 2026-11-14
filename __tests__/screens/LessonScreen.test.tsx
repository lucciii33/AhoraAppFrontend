import React from 'react';
import {fireEvent, render, screen} from '@testing-library/react-native';
import LessonScreen from '../../src/screens/LessonScreen';
import {dailyService, devotionalService} from '../../src/api/contentService';
import {makeDevotional, makeEntry, makeNav, makeProgress, setAuth} from '../helpers';

jest.mock('../../src/context/AuthContext', () => require('../helpers').authMock);
jest.mock('../../src/api/contentService');

const get = devotionalService.get as jest.Mock;
const recent = devotionalService.recent as jest.Mock;
const today = dailyService.today as jest.Mock;

let nav: ReturnType<typeof makeNav>;

beforeEach(() => {
  jest.clearAllMocks();
  setAuth();
  nav = makeNav();
  get.mockResolvedValue(makeDevotional('pedido'));
  recent.mockResolvedValue([makeDevotional('reciente')]);
  today.mockResolvedValue({
    entry: makeEntry({reflection: {summary: {es: ''}, devotional: makeDevotional('del-dia')}}),
    progress: makeProgress(),
  });
});

test('apilada con devotionalId carga ese devocional', async () => {
  render(<LessonScreen navigation={nav} route={{params: {devotionalId: 'pedido'}}} />);
  expect(await screen.findByTestId('lesson-title')).toHaveTextContent('Cita pedido');
  expect(get).toHaveBeenCalledWith('pedido');
  expect(today).not.toHaveBeenCalled();
  expect(screen.getByText('Párrafo uno')).toBeTruthy();
  expect(screen.getByText('Párrafo dos')).toBeTruthy();
  expect(screen.getByText('Amén')).toBeTruthy();
  expect(screen.getByText('RESPIRA')).toBeTruthy();
});

test('como pestaña usa el devocional del día', async () => {
  render(<LessonScreen navigation={nav} switchTab={jest.fn()} />);
  expect(await screen.findByTestId('lesson-title')).toHaveTextContent('Cita del-dia');
  expect(recent).not.toHaveBeenCalled();
});

test('si el día solo trae el id (sin poblar) cae al más reciente', async () => {
  today.mockResolvedValue({
    entry: makeEntry({reflection: {summary: {es: ''}, devotional: 'solo-id'}}),
    progress: makeProgress(),
  });
  render(<LessonScreen navigation={nav} switchTab={jest.fn()} />);
  expect(await screen.findByTestId('lesson-title')).toHaveTextContent('Cita reciente');
  expect(recent).toHaveBeenCalledWith(1);
});

test('sin ningún devocional lo dice', async () => {
  today.mockResolvedValue({entry: null, progress: makeProgress()});
  recent.mockResolvedValue([]);
  render(<LessonScreen navigation={nav} switchTab={jest.fn()} />);
  expect(await screen.findByTestId('lesson-empty')).toHaveTextContent('No hay devocional disponible.');
});

test('sin conexión muestra el vacío, no un spinner eterno', async () => {
  get.mockRejectedValue(new Error('offline'));
  render(<LessonScreen navigation={nav} route={{params: {devotionalId: 'x'}}} />);
  expect(await screen.findByTestId('lesson-empty')).toBeTruthy();
});

test('como pestaña: atrás va a Hoy y el CTA a Compañero', async () => {
  const switchTab = jest.fn();
  render(<LessonScreen navigation={nav} switchTab={switchTab} />);
  await screen.findByTestId('lesson-title');
  fireEvent.press(screen.getByTestId('lesson-back'));
  expect(switchTab).toHaveBeenCalledWith('home');
  fireEvent.press(screen.getByTestId('lesson-go-chat'));
  expect(switchTab).toHaveBeenCalledWith('chat');
});

test('apilada: atrás hace goBack y el CTA abre una conversación', async () => {
  render(<LessonScreen navigation={nav} route={{params: {devotionalId: 'pedido'}}} />);
  await screen.findByTestId('lesson-title');
  fireEvent.press(screen.getByTestId('lesson-back'));
  expect(nav.goBack).toHaveBeenCalled();
  fireEvent.press(screen.getByTestId('lesson-go-chat'));
  expect(nav.navigate).toHaveBeenCalledWith('Conversation', {});
});

test('en inglés muestra el texto inglés del devocional', async () => {
  setAuth({locale: 'en'});
  render(<LessonScreen navigation={nav} route={{params: {devotionalId: 'pedido'}}} />);
  expect(await screen.findByTestId('lesson-title')).toHaveTextContent('Quote pedido');
  expect(screen.getByText('Paragraph one')).toBeTruthy();
});
