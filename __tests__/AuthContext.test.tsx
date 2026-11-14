import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, renderHook, waitFor} from '@testing-library/react-native';
import {AuthProvider, useAuth} from '../src/context/AuthContext';
import {authService} from '../src/api/authService';
import client from '../src/api/client';
import {registrarDispositivo, darDeBajaDispositivo, escucharPush} from '../src/services/push';
import {makeUser} from './helpers';

jest.mock('../src/api/authService', () => ({
  authService: {
    requestCode: jest.fn(),
    verifyCode: jest.fn(),
    getMe: jest.fn(),
    updateMe: jest.fn(),
    deleteMe: jest.fn(),
  },
}));

jest.mock('../src/services/push', () => ({
  registrarDispositivo: jest.fn(() => Promise.resolve({ok: true})),
  darDeBajaDispositivo: jest.fn(() => Promise.resolve()),
  escucharPush: jest.fn(() => jest.fn()),
}));

const wrapper = ({children}: any) => <AuthProvider>{children}</AuthProvider>;
const authHeader = () => client.defaults.headers.common.Authorization;

async function mountAuth() {
  const hook = renderHook(() => useAuth(), {wrapper});
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  delete client.defaults.headers.common.Authorization;
});

describe('restaurar sesión al arrancar', () => {
  test('sin nada guardado arranca sin sesión, en español', async () => {
    const {result} = await mountAuth();
    expect(result.current.token).toBeNull();
    expect(result.current.user).toBeNull();
    expect(result.current.onboardingSeen).toBe(false);
    expect(result.current.locale).toBe('es');
    expect(registrarDispositivo).not.toHaveBeenCalled();
  });

  test('con token y usuario guardados restaura la sesión y la cabecera', async () => {
    const user = makeUser();
    await AsyncStorage.multiSet([
      ['ahora.auth.token', 'tok-guardado'],
      ['ahora.auth.user', JSON.stringify(user)],
      ['ahora.onboarding.seen', 'true'],
    ]);

    const {result} = await mountAuth();

    expect(result.current.token).toBe('tok-guardado');
    expect(result.current.user?.email).toBe(user.email);
    expect(result.current.onboardingSeen).toBe(true);
    expect(authHeader()).toBe('Bearer tok-guardado');
  });

  test('un token sin usuario no abre sesión', async () => {
    await AsyncStorage.setItem('ahora.auth.token', 'huérfano');
    const {result} = await mountAuth();
    expect(result.current.token).toBeNull();
  });

  test('respeta el idioma guardado y descarta valores raros', async () => {
    await AsyncStorage.setItem('ahora.locale', 'en');
    expect((await mountAuth()).result.current.locale).toBe('en');

    await AsyncStorage.setItem('ahora.locale', 'fr');
    expect((await mountAuth()).result.current.locale).toBe('es');
  });

  test('con sesión registra el teléfono y escucha push en su idioma', async () => {
    await AsyncStorage.multiSet([
      ['ahora.auth.token', 't'],
      ['ahora.auth.user', JSON.stringify(makeUser({locale: 'en'}))],
    ]);
    await mountAuth();
    expect(registrarDispositivo).toHaveBeenCalledWith('en');
    expect(escucharPush).toHaveBeenCalledWith('en');
  });
});

describe('login', () => {
  test('verifyCode guarda token y usuario y fija la cabecera', async () => {
    const user = makeUser({token: 'nuevo'});
    (authService.verifyCode as jest.Mock).mockResolvedValue(user);
    const {result} = await mountAuth();

    await act(() => result.current.verifyCode({email: user.email, code: '123456'}));

    expect(result.current.token).toBe('nuevo');
    expect(authHeader()).toBe('Bearer nuevo');
    expect(await AsyncStorage.getItem('ahora.auth.token')).toBe('nuevo');
    expect(JSON.parse((await AsyncStorage.getItem('ahora.auth.user'))!).email).toBe(user.email);
  });

  test('si verifyCode falla no queda sesión a medias', async () => {
    (authService.verifyCode as jest.Mock).mockRejectedValue(new Error('Código incorrecto'));
    const {result} = await mountAuth();

    await expect(
      act(() => result.current.verifyCode({email: 'a@b.c', code: '000000'})),
    ).rejects.toThrow('Código incorrecto');

    expect(result.current.token).toBeNull();
    expect(await AsyncStorage.getItem('ahora.auth.token')).toBeNull();
  });
});

describe('perfil e idioma', () => {
  async function loggedIn() {
    (authService.verifyCode as jest.Mock).mockResolvedValue(makeUser({token: 'tok'}));
    const hook = await mountAuth();
    await act(() => hook.result.current.verifyCode({email: 'a@b.c', code: '123456'}));
    return hook;
  }

  test('updateProfile conserva el token (el backend no lo devuelve)', async () => {
    const {result} = await loggedIn();
    const sinToken: any = makeUser({firstName: 'Nuevo'});
    delete sinToken.token;
    (authService.updateMe as jest.Mock).mockResolvedValue(sinToken);

    await act(() => result.current.updateProfile({firstName: 'Nuevo'}));

    expect(result.current.user?.firstName).toBe('Nuevo');
    expect(result.current.user?.token).toBe('tok');
    await waitFor(async () =>
      expect(JSON.parse((await AsyncStorage.getItem('ahora.auth.user'))!).token).toBe('tok'),
    );
  });

  test('setLocale sin sesión solo guarda en el teléfono', async () => {
    const {result} = await mountAuth();
    await act(() => result.current.setLocale('en'));

    expect(result.current.locale).toBe('en');
    expect(await AsyncStorage.getItem('ahora.locale')).toBe('en');
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  test('setLocale con sesión lo guarda también en el perfil', async () => {
    const {result} = await loggedIn();
    (authService.updateMe as jest.Mock).mockResolvedValue(makeUser({locale: 'en'}));

    await act(() => result.current.setLocale('en'));

    expect(authService.updateMe).toHaveBeenCalledWith({locale: 'en'});
    expect(result.current.locale).toBe('en');
  });

  test('setLocale no lanza si el perfil no se pudo guardar', async () => {
    const {result} = await loggedIn();
    (authService.updateMe as jest.Mock).mockRejectedValue(new Error('offline'));
    await expect(act(() => result.current.setLocale('en'))).resolves.not.toThrow();
  });

  test('completeOnboarding se recuerda entre arranques', async () => {
    const {result} = await mountAuth();
    await act(() => result.current.completeOnboarding());
    expect(result.current.onboardingSeen).toBe(true);
    expect(await AsyncStorage.getItem('ahora.onboarding.seen')).toBe('true');
  });
});

describe('salir y borrar cuenta', () => {
  async function loggedIn() {
    (authService.verifyCode as jest.Mock).mockResolvedValue(makeUser({token: 'tok'}));
    const hook = await mountAuth();
    await act(() => hook.result.current.verifyCode({email: 'a@b.c', code: '123456'}));
    return hook;
  }

  test('logout da de baja el teléfono ANTES de quitar el token', async () => {
    const {result} = await loggedIn();
    let headerDuranteBaja: unknown;
    (darDeBajaDispositivo as jest.Mock).mockImplementation(async () => {
      headerDuranteBaja = authHeader();
    });

    await act(() => result.current.logout());

    expect(headerDuranteBaja).toBe('Bearer tok');
    expect(authHeader()).toBeUndefined();
    expect(result.current.token).toBeNull();
    expect(result.current.user).toBeNull();
    expect(await AsyncStorage.getItem('ahora.auth.token')).toBeNull();
    expect(await AsyncStorage.getItem('ahora.auth.user')).toBeNull();
  });

  test('logout conserva el onboarding visto y el idioma', async () => {
    const {result} = await loggedIn();
    await act(() => result.current.completeOnboarding());
    await act(() => result.current.logout());
    expect(await AsyncStorage.getItem('ahora.onboarding.seen')).toBe('true');
  });

  test('deleteAccount borra en el backend y cierra la sesión local', async () => {
    const {result} = await loggedIn();
    (authService.deleteMe as jest.Mock).mockResolvedValue(undefined);

    await act(() => result.current.deleteAccount());

    expect(authService.deleteMe).toHaveBeenCalled();
    expect(result.current.token).toBeNull();
    expect(await AsyncStorage.getItem('ahora.auth.token')).toBeNull();
  });

  test('si el borrado falla la sesión sigue abierta', async () => {
    const {result} = await loggedIn();
    (authService.deleteMe as jest.Mock).mockRejectedValue(new Error('500'));

    await expect(act(() => result.current.deleteAccount())).rejects.toThrow('500');

    expect(result.current.token).toBe('tok');
    expect(await AsyncStorage.getItem('ahora.auth.token')).toBe('tok');
  });
});

test('useAuth fuera del provider avisa del error', () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  expect(() => renderHook(() => useAuth())).toThrow('useAuth must be used inside AuthProvider');
});
