import React from 'react';
import {fireEvent, render, screen} from '@testing-library/react-native';
import AppNavigator from '../src/navigation/AppNavigator';
import MainTabs from '../src/navigation/MainTabs';
import {conversationService, dailyService, devotionalService} from '../src/api/contentService';
import {makeEntry, makeNav, makeProgress, setAuth} from './helpers';

jest.mock('../src/context/AuthContext', () => require('./helpers').authMock);
jest.mock('../src/api/contentService');

beforeEach(() => {
  jest.clearAllMocks();
  (dailyService.today as jest.Mock).mockResolvedValue({entry: makeEntry(), progress: makeProgress()});
  (dailyService.streak as jest.Mock).mockResolvedValue({streak: {current: 1, longest: 1}, week: []});
  (devotionalService.recent as jest.Mock).mockResolvedValue([]);
  (conversationService.list as jest.Mock).mockResolvedValue([]);
  (conversationService.create as jest.Mock).mockResolvedValue({_id: 'c', title: '', messages: [], lastMessageAt: ''});
});

describe('AppNavigator', () => {
  test('mientras restaura la sesión no enseña ninguna pantalla', () => {
    setAuth({loading: true, token: null});
    render(<AppNavigator />);
    expect(screen.queryByTestId('screen-welcome')).toBeNull();
    expect(screen.queryByTestId('screen-dashboard')).toBeNull();
  });

  test('sin token arranca en la bienvenida', async () => {
    setAuth({token: null, user: null});
    render(<AppNavigator />);
    expect(await screen.findByTestId('screen-welcome')).toBeTruthy();
  });

  test('con token entra directo al panel', async () => {
    setAuth();
    render(<AppNavigator />);
    expect(await screen.findByTestId('screen-dashboard')).toBeTruthy();
    expect(screen.queryByTestId('screen-welcome')).toBeNull();
  });
});

describe('MainTabs', () => {
  beforeEach(() => setAuth());

  test('arranca en Inicio y la barra cambia de pestaña', async () => {
    render(<MainTabs navigation={makeNav()} />);
    expect(await screen.findByTestId('screen-dashboard')).toBeTruthy();

    fireEvent.press(screen.getByTestId('tab-home'));
    expect(await screen.findByTestId('screen-home')).toBeTruthy();
    expect(screen.queryByTestId('screen-dashboard')).toBeNull();

    fireEvent.press(screen.getByTestId('tab-lesson'));
    expect(await screen.findByTestId('screen-lesson')).toBeTruthy();

    fireEvent.press(screen.getByTestId('tab-chat'));
    expect(await screen.findByTestId('screen-chats')).toBeTruthy();

    fireEvent.press(screen.getByTestId('tab-dashboard'));
    expect(await screen.findByTestId('screen-dashboard')).toBeTruthy();
  });

  test('atrás en la lista de chats vuelve a la pestaña de la que se vino', async () => {
    render(<MainTabs navigation={makeNav()} />);
    await screen.findByTestId('screen-dashboard');
    fireEvent.press(screen.getByTestId('tab-chat'));
    fireEvent.press(await screen.findByTestId('chats-back'));
    expect(await screen.findByTestId('screen-dashboard')).toBeTruthy();

    fireEvent.press(screen.getByTestId('tab-home'));
    fireEvent.press(await screen.findByTestId('home-companion'));
    fireEvent.press(await screen.findByTestId('chats-back'));
    expect(await screen.findByTestId('screen-home')).toBeTruthy();
  });

  test('atrás en Devocional vuelve a la pestaña de la que se vino', async () => {
    render(<MainTabs navigation={makeNav()} />);
    await screen.findByTestId('screen-dashboard');
    fireEvent.press(screen.getByTestId('tab-lesson'));
    fireEvent.press(await screen.findByTestId('lesson-back'));
    expect(await screen.findByTestId('screen-dashboard')).toBeTruthy();
  });

  test('la tarjeta de tarea del panel abre Hoy', async () => {
    render(<MainTabs navigation={makeNav()} />);
    fireEvent.press(await screen.findByTestId('dashboard-task'));
    expect(await screen.findByTestId('screen-home')).toBeTruthy();
  });

  test('las etiquetas de la barra siguen el idioma', async () => {
    setAuth({locale: 'en'});
    render(<MainTabs navigation={makeNav()} />);
    await screen.findByTestId('screen-dashboard');
    ['Home', 'Today', 'Devotional', 'Companion'].forEach(l =>
      expect(screen.getAllByText(l).length).toBeGreaterThan(0),
    );
  });
});
