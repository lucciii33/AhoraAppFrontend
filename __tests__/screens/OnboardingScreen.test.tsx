import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import OnboardingScreen from '../../src/screens/OnboardingScreen';
import {pedirPermiso, crearCanal} from '../../src/services/push';
import {makeNav, setAuth, spyAlert} from '../helpers';

jest.mock('../../src/context/AuthContext', () => require('../helpers').authMock);
jest.mock('../../src/services/push', () => ({
  pedirPermiso: jest.fn(() => Promise.resolve(true)),
  crearCanal: jest.fn(() => Promise.resolve()),
}));

let nav: ReturnType<typeof makeNav>;
let auth: any;
let alert: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  nav = makeNav();
  auth = setAuth({token: null, user: null});
  alert = spyAlert();
});

afterEach(() => alert.mockRestore());

const renderIt = () => render(<OnboardingScreen navigation={nav} />);
const press = (id: string) => fireEvent.press(screen.getByTestId(id));

async function goToStep2() {
  renderIt();
  press('onboarding-lang-es');
  await screen.findByTestId('screen-onboarding-2');
}

async function fillName(name = 'Angelo') {
  fireEvent.changeText(screen.getByTestId('onboarding-firstname-input'), name);
}

async function fillBirth(d: string, m: string, y: string) {
  fireEvent.changeText(screen.getByTestId('onboarding-birthday-input'), d);
  fireEvent.changeText(screen.getByTestId('onboarding-birthmonth-input'), m);
  fireEvent.changeText(screen.getByTestId('onboarding-birthyear-input'), y);
}

describe('paso 1 · idioma', () => {
  test('arranca en el paso 1 con los dos idiomas', () => {
    renderIt();
    expect(screen.getByTestId('screen-onboarding-1')).toBeTruthy();
    expect(screen.getByTestId('onboarding-lang-es')).toBeTruthy();
    expect(screen.getByTestId('onboarding-lang-en')).toBeTruthy();
  });

  test('elegir idioma lo aplica y avanza solo', async () => {
    renderIt();
    press('onboarding-lang-en');
    await screen.findByTestId('screen-onboarding-2');
    expect(auth.setLocale).toHaveBeenCalledWith('en');
  });

  test('atrás en el paso 1 sale del onboarding', () => {
    renderIt();
    press('onboarding-back');
    expect(nav.goBack).toHaveBeenCalled();
  });
});

describe('paso 2 · datos', () => {
  test('el nombre es obligatorio', async () => {
    await goToStep2();
    press('onboarding-continue');
    expect(alert).toHaveBeenCalledWith('¿Cómo te llamas?', expect.any(String));
    expect(screen.getByTestId('screen-onboarding-2')).toBeTruthy();
  });

  test('un nombre de solo espacios no vale', async () => {
    await goToStep2();
    await fillName('   ');
    press('onboarding-continue');
    expect(alert).toHaveBeenCalledWith('¿Cómo te llamas?', expect.any(String));
  });

  test('con solo el nombre avanza (la fecha es opcional)', async () => {
    await goToStep2();
    await fillName();
    press('onboarding-continue');
    await screen.findByTestId('screen-onboarding-3');
    expect(alert).not.toHaveBeenCalled();
  });

  test.each([
    ['incompleta', '15', '', '1990'],
    ['31 de febrero', '31', '02', '2000'],
    ['mes 13', '10', '13', '1990'],
    ['año < 1900', '01', '01', '1899'],
    ['en el futuro', '01', '01', String(new Date().getFullYear() + 1)],
    ['no numérica', 'aa', '01', '1990'],
  ])('fecha inválida (%s) no deja avanzar', async (_caso, d, m, y) => {
    await goToStep2();
    await fillName();
    await fillBirth(d, m, y);
    press('onboarding-continue');
    expect(alert).toHaveBeenCalledWith('Revisa la fecha', expect.any(String));
    expect(screen.getByTestId('screen-onboarding-2')).toBeTruthy();
  });

  test('29 de febrero en año bisiesto es válido', async () => {
    await goToStep2();
    await fillName();
    await fillBirth('29', '02', '2000');
    press('onboarding-continue');
    await screen.findByTestId('screen-onboarding-3');
  });

  test('atrás vuelve al paso anterior, no sale', async () => {
    await goToStep2();
    press('onboarding-back');
    expect(screen.getByTestId('screen-onboarding-1')).toBeTruthy();
    expect(nav.goBack).not.toHaveBeenCalled();
  });
});

describe('paso 3 · qué entregar', () => {
  async function goToStep3() {
    await goToStep2();
    await fillName();
    press('onboarding-continue');
    await screen.findByTestId('screen-onboarding-3');
  }

  test('"ansiedad" viene marcada de fábrica y el resto no', async () => {
    await goToStep3();
    expect(screen.getByTestId('onboarding-chip-ansiedad').props.accessibilityState).toEqual({selected: true});
    expect(screen.getByTestId('onboarding-chip-miedo').props.accessibilityState).toEqual({selected: false});
  });

  test('tocar un chip lo marca y volver a tocarlo lo desmarca', async () => {
    await goToStep3();
    press('onboarding-chip-enojo');
    expect(screen.getByTestId('onboarding-chip-enojo').props.accessibilityState).toEqual({selected: true});
    press('onboarding-chip-enojo');
    expect(screen.getByTestId('onboarding-chip-enojo').props.accessibilityState).toEqual({selected: false});
  });

  test('hay 8 opciones', async () => {
    await goToStep3();
    expect(screen.getAllByTestId(/^onboarding-chip-/)).toHaveLength(8);
  });
});

describe('paso 4 · hora y permiso', () => {
  async function goToStep4() {
    await goToStep2();
    await fillName();
    press('onboarding-continue');
    await screen.findByTestId('screen-onboarding-3');
    press('onboarding-continue');
    await screen.findByTestId('screen-onboarding-4');
  }

  test('ofrece las 48 medias horas del día', async () => {
    await goToStep4();
    expect(screen.getAllByTestId(/^onboarding-time-/)).toHaveLength(48);
    expect(screen.getByTestId('onboarding-time-00:00')).toBeTruthy();
    expect(screen.getByTestId('onboarding-time-23:30')).toBeTruthy();
    expect(screen.getByText('12:00 AM')).toBeTruthy();
    expect(screen.getByText('12:30 PM')).toBeTruthy();
  });

  test('con permiso concedido crea el canal y avanza sin avisar', async () => {
    await goToStep4();
    press('onboarding-continue');
    await screen.findByTestId('screen-onboarding-5');
    expect(pedirPermiso).toHaveBeenCalled();
    expect(crearCanal).toHaveBeenCalledWith('es');
    expect(alert).not.toHaveBeenCalled();
  });

  test('si niega el permiso avisa pero sigue adelante', async () => {
    (pedirPermiso as jest.Mock).mockResolvedValueOnce(false);
    await goToStep4();
    press('onboarding-continue');
    await screen.findByTestId('screen-onboarding-5');
    expect(alert).toHaveBeenCalledWith('No pasa nada', expect.any(String));
    expect(crearCanal).not.toHaveBeenCalled();
  });

  test('si el sistema falla al pedir permiso el onboarding sigue', async () => {
    (pedirPermiso as jest.Mock).mockRejectedValueOnce(new Error('boom'));
    await goToStep4();
    press('onboarding-continue');
    await screen.findByTestId('screen-onboarding-5');
  });
});

test('recorrido completo: manda el perfil y el onboarding a Auth', async () => {
  renderIt();
  press('onboarding-lang-es');
  await screen.findByTestId('screen-onboarding-2');
  fireEvent.changeText(screen.getByTestId('onboarding-firstname-input'), '  Angelo  ');
  fireEvent.changeText(screen.getByTestId('onboarding-lastname-input'), ' Maiele ');
  await fillBirth('15', '03', '1990');
  fireEvent.changeText(screen.getByTestId('onboarding-country-input'), ' México ');
  press('onboarding-continue');

  await screen.findByTestId('screen-onboarding-3');
  press('onboarding-chip-enojo');
  press('onboarding-continue');

  await screen.findByTestId('screen-onboarding-4');
  press('onboarding-time-07:00');
  press('onboarding-continue');

  await screen.findByTestId('screen-onboarding-5');
  press('onboarding-create');

  await waitFor(() => expect(nav.navigate).toHaveBeenCalled());
  expect(auth.completeOnboarding).toHaveBeenCalled();
  expect(nav.navigate).toHaveBeenCalledWith('Auth', {
    profile: {
      firstName: 'Angelo',
      lastName: 'Maiele',
      birthDate: '1990-03-15T00:00:00.000Z',
      country: 'México',
    },
    onboarding: {
      completed: true,
      entregar: ['ansiedad', 'enojo'],
      reminderTime: '07:00',
    },
  });
});

test('sin fecha de nacimiento manda birthDate null', async () => {
  await goToStep2();
  await fillName();
  press('onboarding-continue');
  await screen.findByTestId('screen-onboarding-3');
  press('onboarding-continue');
  await screen.findByTestId('screen-onboarding-4');
  press('onboarding-continue');
  await screen.findByTestId('screen-onboarding-5');
  press('onboarding-create');

  await waitFor(() => expect(nav.navigate).toHaveBeenCalled());
  const params = nav.navigate.mock.calls[0][1];
  expect(params.profile.birthDate).toBeNull();
  expect(params.onboarding.reminderTime).toBe('06:30');
});

test('en inglés los textos salen en inglés', async () => {
  setAuth({token: null, user: null, locale: 'en'});
  renderIt();
  press('onboarding-lang-en');
  await screen.findByTestId('screen-onboarding-2');
  expect(screen.getByText('Tell us\nabout you')).toBeTruthy();
  press('onboarding-continue');
  expect(alert).toHaveBeenCalledWith('What is your name?', expect.any(String));
});
