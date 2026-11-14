import {Alert} from 'react-native';
import type {AuthUser} from '../src/api/authService';
import type {DailyEntry, Devotional, Progress} from '../src/api/types';

// Las pantallas leen la sesión de `useAuth`. En vez de montar el
// AuthProvider entero (AsyncStorage, push…), cada prueba fija el valor que
// quiere con `setAuth` y el mock de abajo lo devuelve.
//
// Uso en cada archivo de pruebas de pantallas:
//   jest.mock('../src/context/AuthContext', () => require('./helpers').authMock);
let current: any;

export const authMock = {
  useAuth: () => current,
  AuthProvider: ({children}: any) => children,
};

export function setAuth(overrides: Record<string, any> = {}) {
  current = {
    user: makeUser(),
    token: 'tok',
    loading: false,
    onboardingSeen: true,
    locale: 'es',
    requestCode: jest.fn(() => Promise.resolve({ok: true, email: 'a@b.c', isNew: false, message: ''})),
    verifyCode: jest.fn(() => Promise.resolve()),
    updateProfile: jest.fn(() => Promise.resolve()),
    setUser: jest.fn(),
    setLocale: jest.fn(() => Promise.resolve()),
    logout: jest.fn(() => Promise.resolve()),
    deleteAccount: jest.fn(() => Promise.resolve()),
    completeOnboarding: jest.fn(() => Promise.resolve()),
    ...overrides,
  };
  return current;
}

export function makeNav() {
  return {navigate: jest.fn(), goBack: jest.fn()};
}

// Alert.alert no pinta nada en Jest: lo espiamos para comprobar qué se dijo
// y, si hace falta, pulsar uno de sus botones.
export function spyAlert() {
  return jest.spyOn(Alert, 'alert').mockImplementation(() => {});
}

export function pressAlertButton(spy: jest.SpyInstance, text: string) {
  const buttons = spy.mock.calls[spy.mock.calls.length - 1][2] as any[];
  const btn = buttons.find(b => b.text === text);
  if (!btn) throw new Error(`El Alert no tiene un botón «${text}»`);
  return btn.onPress?.();
}

// ── Datos de prueba ─────────────────────────────────────────────

export function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    _id: 'u1',
    firstName: 'Angelo',
    lastName: 'Maiele',
    email: 'angelo@ahora.app',
    locale: 'es',
    country: 'México',
    streak: {current: 3, longest: 5, lastActiveDate: null, totalPrayers: 7, totalTasks: 2},
    token: 'tok',
    ...overrides,
  };
}

const lt = (es: string, en = `${es} (en)`) => ({es, en});

export function makeDevotional(id = 'd1', overrides: Partial<Devotional> = {}): Devotional {
  return {
    _id: id,
    dayNumber: 1,
    quote: lt(`Cita ${id}`, `Quote ${id}`),
    reference: lt('Salmo 23:1', 'Psalm 23:1'),
    readingMinutes: 4,
    body: [lt('Párrafo uno', 'Paragraph one'), lt('Párrafo dos', 'Paragraph two')],
    closingPrayer: lt('Amén'),
    practice: {title: lt('Respira'), text: lt('Respira hondo')},
    type: 'reflexion',
    tint: 'sky',
    ...overrides,
  };
}

export function makeEntry(overrides: Partial<DailyEntry> = {}): DailyEntry {
  return {
    _id: 'e1',
    dayNumber: 1,
    morningPrayer: lt('Oración de la mañana', 'Morning prayer'),
    reflection: {summary: lt('Resumen de la reflexión', 'Reflection summary')},
    practice: {title: lt('Silencio'), text: lt('Un minuto'), question: lt('¿Qué oíste?')},
    task: {title: lt('Mirar atrás'), prompt: lt('Escribe un recuerdo', 'Write a memory')},
    nightReminder: {title: lt('Descansa'), text: lt('Él vela')},
    ...overrides,
  };
}

export function makeProgress(stations: Partial<Progress['stations']> = {}): Progress {
  return {
    _id: 'p1',
    day: '2026-10-28',
    dayNumber: 1,
    stations: {
      oracion: false,
      reflexion: false,
      practica: false,
      tarea: false,
      recordatorio: false,
      ...stations,
    },
    visited: true,
    taskText: '',
  };
}
