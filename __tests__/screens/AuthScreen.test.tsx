import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import AuthScreen from '../../src/screens/AuthScreen';
import {makeNav, setAuth, spyAlert} from '../helpers';

jest.mock('../../src/context/AuthContext', () => require('../helpers').authMock);

let nav: ReturnType<typeof makeNav>;
let auth: any;
let alert: jest.SpyInstance;

beforeEach(() => {
  nav = makeNav();
  auth = setAuth({token: null, user: null});
  alert = spyAlert();
});

afterEach(() => alert.mockRestore());

const press = (id: string) => fireEvent.press(screen.getByTestId(id));

const onboardingParams = {
  profile: {firstName: 'Angelo', lastName: 'Maiele', birthDate: null, country: 'México'},
  onboarding: {completed: true, entregar: ['ansiedad'], reminderTime: '07:00'},
};

async function toCodeStep(params?: any, email = 'angelo@ahora.app') {
  render(<AuthScreen navigation={nav} route={{params}} />);
  fireEvent.changeText(screen.getByTestId('auth-email-input'), email);
  press('auth-send-code');
  await screen.findByTestId('screen-auth-code');
}

describe('paso correo', () => {
  test.each(['', '   ', 'sin-arroba.com'])('rechaza el correo «%s»', email => {
    render(<AuthScreen navigation={nav} route={{}} />);
    fireEvent.changeText(screen.getByTestId('auth-email-input'), email);
    press('auth-send-code');
    expect(alert).toHaveBeenCalledWith('Revisa tu correo', expect.any(String));
    expect(auth.requestCode).not.toHaveBeenCalled();
  });

  test('pide el código con el correo limpio y el idioma', async () => {
    await toCodeStep(undefined, '  angelo@ahora.app ');
    expect(auth.requestCode).toHaveBeenCalledWith({
      email: 'angelo@ahora.app',
      firstName: undefined,
      locale: 'es',
    });
  });

  test('si viene del onboarding manda también el nombre', async () => {
    await toCodeStep(onboardingParams);
    expect(auth.requestCode).toHaveBeenCalledWith(expect.objectContaining({firstName: 'Angelo'}));
  });

  test('en dev muestra el código que devuelve el backend', async () => {
    auth.requestCode.mockResolvedValueOnce({ok: true, devCode: '424242'});
    await toCodeStep();
    expect(screen.getByTestId('auth-dev-code')).toHaveTextContent('Dev: 424242');
  });

  test('sin devCode no muestra pista', async () => {
    await toCodeStep();
    expect(screen.queryByTestId('auth-dev-code')).toBeNull();
  });

  test('si falla el envío avisa y se queda en el correo', async () => {
    auth.requestCode.mockRejectedValueOnce(new Error('Demasiados intentos'));
    render(<AuthScreen navigation={nav} route={{}} />);
    fireEvent.changeText(screen.getByTestId('auth-email-input'), 'a@b.c');
    press('auth-send-code');
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('No se pudo enviar', 'Demasiados intentos'),
    );
    expect(screen.getByTestId('screen-auth-email')).toBeTruthy();
  });

  test('atrás en el correo vuelve a la pantalla anterior', () => {
    render(<AuthScreen navigation={nav} route={{}} />);
    press('auth-back');
    expect(nav.goBack).toHaveBeenCalled();
  });

  test('los botones de SSO están ocultos (Apple rechaza botones muertos)', () => {
    render(<AuthScreen navigation={nav} route={{}} />);
    expect(screen.queryByTestId('auth-sso-apple')).toBeNull();
    expect(screen.queryByTestId('auth-sso-google')).toBeNull();
  });
});

describe('paso código', () => {
  test('un código de menos de 4 cifras no se envía', async () => {
    await toCodeStep();
    fireEvent.changeText(screen.getByTestId('auth-code-input'), '12');
    press('auth-verify');
    expect(alert).toHaveBeenCalledWith('Falta el código', expect.any(String));
    expect(auth.verifyCode).not.toHaveBeenCalled();
  });

  test('login de cuenta existente: verifica y NO toca el perfil', async () => {
    await toCodeStep();
    fireEvent.changeText(screen.getByTestId('auth-code-input'), ' 123456 ');
    press('auth-verify');
    await waitFor(() =>
      expect(auth.verifyCode).toHaveBeenCalledWith({email: 'angelo@ahora.app', code: '123456'}),
    );
    expect(auth.updateProfile).not.toHaveBeenCalled();
  });

  test('registro: tras verificar guarda el perfil del onboarding', async () => {
    await toCodeStep(onboardingParams);
    fireEvent.changeText(screen.getByTestId('auth-code-input'), '123456');
    press('auth-verify');
    await waitFor(() => expect(auth.updateProfile).toHaveBeenCalled());
    expect(auth.updateProfile).toHaveBeenCalledWith({
      firstName: 'Angelo',
      lastName: 'Maiele',
      birthDate: null,
      country: 'México',
      locale: 'es',
      onboarding: onboardingParams.onboarding,
    });
  });

  test('si guardar el perfil falla, el login sigue sin avisar', async () => {
    auth.updateProfile.mockRejectedValueOnce(new Error('500'));
    await toCodeStep(onboardingParams);
    fireEvent.changeText(screen.getByTestId('auth-code-input'), '123456');
    press('auth-verify');
    await waitFor(() => expect(auth.updateProfile).toHaveBeenCalled());
    expect(alert).not.toHaveBeenCalled();
  });

  test('código incorrecto avisa con el mensaje del backend', async () => {
    auth.verifyCode.mockRejectedValueOnce(new Error('Código inválido o caducado'));
    await toCodeStep();
    fireEvent.changeText(screen.getByTestId('auth-code-input'), '000000');
    press('auth-verify');
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Código incorrecto', 'Código inválido o caducado'),
    );
    expect(auth.updateProfile).not.toHaveBeenCalled();
  });

  test('reenviar vuelve a pedir el código', async () => {
    await toCodeStep();
    press('auth-resend');
    await waitFor(() => expect(auth.requestCode).toHaveBeenCalledTimes(2));
  });

  test('atrás desde el código vuelve al correo sin salir', async () => {
    await toCodeStep();
    press('auth-back');
    expect(screen.getByTestId('screen-auth-email')).toBeTruthy();
    expect(nav.goBack).not.toHaveBeenCalled();
  });

  test('muestra a qué correo se envió', async () => {
    await toCodeStep();
    expect(screen.getByText('Te enviamos un código a angelo@ahora.app.')).toBeTruthy();
  });
});
