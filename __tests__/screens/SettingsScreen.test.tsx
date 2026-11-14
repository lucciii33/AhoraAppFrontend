import React from 'react';
import {Linking} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import SettingsScreen from '../../src/screens/SettingsScreen';
import {PRIVACY_URL, TERMS_URL} from '../../src/api/client';
import {makeNav, makeUser, pressAlertButton, setAuth, spyAlert} from '../helpers';

jest.mock('../../src/context/AuthContext', () => require('../helpers').authMock);

let nav: ReturnType<typeof makeNav>;
let auth: any;
let alert: jest.SpyInstance;

beforeEach(() => {
  nav = makeNav();
  auth = setAuth({user: makeUser({birthDate: '1990-03-15T00:00:00.000Z', age: 36})});
  alert = spyAlert();
});

afterEach(() => alert.mockRestore());

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const renderIt = () => render(<SettingsScreen navigation={nav} />);

describe('perfil', () => {
  test('rellena el formulario con los datos actuales', () => {
    renderIt();
    expect(screen.getByText('angelo@ahora.app')).toBeTruthy();
    expect(screen.getByTestId('settings-firstname-input').props.value).toBe('Angelo');
    expect(screen.getByTestId('settings-lastname-input').props.value).toBe('Maiele');
    expect(screen.getByTestId('settings-country-input').props.value).toBe('México');
  });

  test('muestra la fecha de nacimiento (sin desfase de zona) y la edad', () => {
    renderIt();
    expect(screen.getByText(/15 de marzo de 1990/)).toBeTruthy();
    expect(screen.getByText(/36 años/)).toBeTruthy();
  });

  test('sin fecha de nacimiento no muestra la sección', () => {
    setAuth({user: makeUser({birthDate: null})});
    renderIt();
    expect(screen.queryByText('FECHA DE NACIMIENTO')).toBeNull();
  });

  test('guardar manda los campos limpios y confirma', async () => {
    renderIt();
    fireEvent.changeText(screen.getByTestId('settings-firstname-input'), '  Ana ');
    fireEvent.changeText(screen.getByTestId('settings-country-input'), ' España ');
    press('settings-save');
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Guardado'));
    expect(auth.updateProfile).toHaveBeenCalledWith({firstName: 'Ana', lastName: 'Maiele', country: 'España'});
  });

  test('no deja guardar el nombre vacío', () => {
    renderIt();
    fireEvent.changeText(screen.getByTestId('settings-firstname-input'), '  ');
    press('settings-save');
    expect(alert).toHaveBeenCalledWith('¿Cómo te llamas?', expect.any(String));
    expect(auth.updateProfile).not.toHaveBeenCalled();
  });

  test('si falla al guardar lo dice', async () => {
    auth.updateProfile.mockRejectedValueOnce(new Error('Servidor caído'));
    renderIt();
    press('settings-save');
    await waitFor(() => expect(alert).toHaveBeenCalledWith('No se pudo guardar', 'Servidor caído'));
  });
});

describe('idioma', () => {
  test('cambiar a inglés llama a setLocale', () => {
    renderIt();
    press('settings-lang-en');
    expect(auth.setLocale).toHaveBeenCalledWith('en');
  });

  test('en inglés la pantalla está en inglés', () => {
    setAuth({locale: 'en', user: makeUser({birthDate: '1990-03-15T00:00:00.000Z', age: 36})});
    renderIt();
    expect(screen.getByText('Your profile')).toBeTruthy();
    expect(screen.getByText(/March 15, 1990/)).toBeTruthy();
    expect(screen.getByText(/36 years/)).toBeTruthy();
  });
});

describe('legales', () => {
  test('abre privacidad y términos', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderIt();
    press('settings-privacy');
    press('settings-terms');
    expect(open).toHaveBeenCalledWith(PRIVACY_URL);
    expect(open).toHaveBeenCalledWith(TERMS_URL);
    open.mockRestore();
  });
});

describe('eliminar cuenta (requisito de App Store)', () => {
  test('pide confirmación antes de borrar', () => {
    renderIt();
    press('settings-delete-account');
    expect(alert).toHaveBeenCalledWith('¿Eliminar tu cuenta?', expect.any(String), expect.any(Array));
    expect(auth.deleteAccount).not.toHaveBeenCalled();
  });

  test('cancelar no borra', () => {
    renderIt();
    press('settings-delete-account');
    pressAlertButton(alert, 'Cancelar');
    expect(auth.deleteAccount).not.toHaveBeenCalled();
  });

  test('confirmar borra la cuenta', async () => {
    renderIt();
    press('settings-delete-account');
    await act(() => pressAlertButton(alert, 'Eliminar'));
    expect(auth.deleteAccount).toHaveBeenCalled();
  });

  test('si falla avisa y deja volver a intentarlo', async () => {
    auth.deleteAccount.mockRejectedValueOnce(new Error('500'));
    renderIt();
    press('settings-delete-account');
    await act(() => pressAlertButton(alert, 'Eliminar'));
    await waitFor(() => expect(alert).toHaveBeenLastCalledWith('No se pudo eliminar', '500'));
    expect(screen.getByText('Eliminar cuenta')).toBeTruthy();
  });
});

test('atrás', () => {
  renderIt();
  press('settings-back');
  expect(nav.goBack).toHaveBeenCalled();
});
