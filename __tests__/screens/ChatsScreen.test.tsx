import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import ChatsScreen from '../../src/screens/ChatsScreen';
import {conversationService} from '../../src/api/contentService';
import {makeNav, setAuth} from '../helpers';

jest.mock('../../src/context/AuthContext', () => require('../helpers').authMock);
jest.mock('../../src/api/contentService');

const list = conversationService.list as jest.Mock;
const DAY = 86400000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

let nav: ReturnType<typeof makeNav>;

beforeEach(() => {
  jest.clearAllMocks();
  setAuth();
  nav = makeNav();
  list.mockResolvedValue([
    {_id: 'hoy', title: 'Ansiedad', preview: 'Hoy me siento inquieta', lastMessageAt: new Date().toISOString()},
    {_id: 'semana', title: 'Gratitud', preview: 'Gracias por todo', lastMessageAt: ago(3)},
    {_id: 'viejo', title: 'Perdón', preview: 'Me cuesta perdonar', lastMessageAt: ago(30)},
  ]);
});

async function renderLoaded() {
  render(<ChatsScreen navigation={nav} />);
  await screen.findByTestId('chats-item-hoy');
}

test('pide las 20 últimas y las agrupa por recencia', async () => {
  await renderLoaded();
  expect(list).toHaveBeenCalledWith(20);
  expect(screen.getByText('HOY')).toBeTruthy();
  expect(screen.getByText('ESTA SEMANA')).toBeTruthy();
  expect(screen.getByText('ANTERIORES')).toBeTruthy();
});

test('oculta los grupos vacíos', async () => {
  list.mockResolvedValue([{_id: 'hoy', title: 'A', preview: '', lastMessageAt: new Date().toISOString()}]);
  await renderLoaded();
  expect(screen.queryByText('ESTA SEMANA')).toBeNull();
  expect(screen.queryByText('ANTERIORES')).toBeNull();
});

test('la búsqueda filtra por título y vista previa, sin distinguir mayúsculas', async () => {
  await renderLoaded();
  fireEvent.changeText(screen.getByTestId('chats-search-input'), 'GRACIAS');
  expect(screen.getByTestId('chats-item-semana')).toBeTruthy();
  expect(screen.queryByTestId('chats-item-hoy')).toBeNull();
  expect(screen.queryByTestId('chats-item-viejo')).toBeNull();

  fireEvent.changeText(screen.getByTestId('chats-search-input'), 'perdón');
  expect(screen.getByTestId('chats-item-viejo')).toBeTruthy();
});

test('búsqueda sin resultados lo dice', async () => {
  await renderLoaded();
  fireEvent.changeText(screen.getByTestId('chats-search-input'), 'xyz');
  expect(screen.getByTestId('chats-empty')).toHaveTextContent('No encontramos conversaciones con «xyz».');
});

test('sin conversaciones invita a empezar', async () => {
  list.mockResolvedValue([]);
  render(<ChatsScreen navigation={nav} />);
  await waitFor(() => expect(list).toHaveBeenCalled());
  expect(screen.getByTestId('chats-empty')).toHaveTextContent('Empieza tu primera conversación.');
});

test('sin conexión muestra el estado vacío sin reventar', async () => {
  list.mockRejectedValue(new Error('offline'));
  render(<ChatsScreen navigation={nav} />);
  await waitFor(() => expect(list).toHaveBeenCalled());
  expect(screen.getByTestId('chats-empty')).toBeTruthy();
});

test('abrir una conversación pasa id y título', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('chats-item-semana'));
  expect(nav.navigate).toHaveBeenCalledWith('Conversation', {conversationId: 'semana', title: 'Gratitud'});
});

test.each(['chats-new', 'chats-new-card'])('%s abre una conversación nueva', async id => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId(id));
  expect(nav.navigate).toHaveBeenCalledWith('Conversation', {new: true});
});

test('atrás', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('chats-back'));
  expect(nav.goBack).toHaveBeenCalled();
});

test('en inglés agrupa con etiquetas inglesas', async () => {
  setAuth({locale: 'en'});
  await renderLoaded();
  expect(screen.getByText('TODAY')).toBeTruthy();
  expect(screen.getByText('THIS WEEK')).toBeTruthy();
  expect(screen.getByText('EARLIER')).toBeTruthy();
});
