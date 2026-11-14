import {L, fechaHoy, tr, t} from '../src/i18n';

describe('L — texto localizado', () => {
  test('elige el idioma pedido', () => {
    expect(L({es: 'Hola', en: 'Hello'}, 'en')).toBe('Hello');
    expect(L({es: 'Hola', en: 'Hello'}, 'es')).toBe('Hola');
  });

  test('sin traducción cae al español y luego al inglés', () => {
    expect(L({es: 'Solo español'}, 'en')).toBe('Solo español');
    expect(L({en: 'Only English'}, 'es')).toBe('Only English');
  });

  test('acepta strings planos y vacíos', () => {
    expect(L('plano', 'en')).toBe('plano');
    expect(L(null)).toBe('');
    expect(L(undefined)).toBe('');
    expect(L({})).toBe('');
  });

  test('por defecto usa español', () => {
    expect(L({es: 'Hola', en: 'Hello'})).toBe('Hola');
  });
});

describe('fechaHoy', () => {
  const miercoles = new Date(2026, 9, 28);

  test('formato español', () => {
    expect(fechaHoy('es', miercoles)).toBe('Miércoles, 28 de octubre');
  });

  test('formato inglés', () => {
    expect(fechaHoy('en', miercoles)).toBe('Wednesday, October 28');
  });

  test('domingo y enero (bordes de los arrays)', () => {
    expect(fechaHoy('es', new Date(2026, 0, 4))).toBe('Domingo, 4 de enero');
    expect(fechaHoy('en', new Date(2026, 11, 31))).toBe('Thursday, December 31');
  });
});

describe('tr — textos fijos', () => {
  test('devuelve el diccionario del idioma', () => {
    expect(tr('en').verify).toBe('Enter');
    expect(tr('es').verify).toBe('Entrar');
  });

  test('un idioma desconocido cae al español', () => {
    expect(tr('fr' as any)).toBe(t.es);
  });

  test('los dos idiomas tienen exactamente las mismas claves', () => {
    expect(Object.keys(t.en).sort()).toEqual(Object.keys(t.es).sort());
  });
});
