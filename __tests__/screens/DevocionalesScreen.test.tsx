import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import DevocionalesScreen from '../../src/screens/DevocionalesScreen';
import {devotionalService} from '../../src/api/contentService';
import {makeDevotional, makeNav, setAuth} from '../helpers';

jest.mock('../../src/context/AuthContext', () => require('../helpers').authMock);
jest.mock('../../src/api/contentService');

const list = devotionalService.list as jest.Mock;
let nav: ReturnType<typeof makeNav>;

beforeEach(() => {
  jest.clearAllMocks();
  setAuth();
  nav = makeNav();
  list.mockImplementation(async (page: number) => ({
    items: [makeDevotional(`p${page}-a`), makeDevotional(`p${page}-b`)],
    page,
    total: 14,
    totalPages: 3,
  }));
});

async function renderLoaded() {
  render(<DevocionalesScreen navigation={nav} />);
  await screen.findByTestId('devocionales-item-p1-a');
}

test('carga la página 1 de 6 en 6 y muestra el total', async () => {
  await renderLoaded();
  expect(list).toHaveBeenCalledWith(1, 6);
  expect(screen.getByText('14 devocionales · 3 páginas')).toBeTruthy();
  expect(screen.getAllByTestId(/^devocionales-page-/)).toHaveLength(3);
});

test('ir a una página carga esa página', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('devocionales-page-3'));
  await screen.findByTestId('devocionales-item-p3-a');
  expect(list).toHaveBeenLastCalledWith(3, 6);
});

test('siguiente y anterior', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('devocionales-next'));
  await screen.findByTestId('devocionales-item-p2-a');
  fireEvent.press(screen.getByTestId('devocionales-prev'));
  await screen.findByTestId('devocionales-item-p1-a');
});

test('anterior en la primera página no pide nada', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('devocionales-prev'));
  expect(list).toHaveBeenCalledTimes(1);
});

test('siguiente en la última página no se pasa', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('devocionales-page-3'));
  await screen.findByTestId('devocionales-item-p3-a');
  fireEvent.press(screen.getByTestId('devocionales-next'));
  expect(list).toHaveBeenCalledTimes(2);
});

test('tocar un devocional abre la lección', async () => {
  await renderLoaded();
  fireEvent.press(screen.getByTestId('devocionales-item-p1-b'));
  expect(nav.navigate).toHaveBeenCalledWith('Lesson', {devotionalId: 'p1-b'});
});

test('sin conexión no revienta', async () => {
  list.mockRejectedValue(new Error('offline'));
  render(<DevocionalesScreen navigation={nav} />);
  await waitFor(() => expect(list).toHaveBeenCalled());
  expect(screen.getByText('0 devocionales · 1 páginas')).toBeTruthy();
});
