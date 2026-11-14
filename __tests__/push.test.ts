import notifee from '@notifee/react-native';
import * as messaging from '@react-native-firebase/messaging';
import {deviceService} from '../src/api/deviceService';
import {
  registrarDispositivo,
  darDeBajaDispositivo,
  escucharPush,
  pedirPermiso,
  tienePermiso,
  zonaHoraria,
} from '../src/services/push';

jest.mock('../src/api/deviceService', () => ({
  deviceService: {register: jest.fn(), unregister: jest.fn()},
}));

const AUTHORIZED = 1;
const DENIED = 0;
const NOT_DETERMINED = -1;

const settings = notifee.getNotificationSettings as jest.Mock;
const request = notifee.requestPermission as jest.Mock;
const getToken = messaging.getToken as jest.Mock;
const register = deviceService.register as jest.Mock;
const unregister = deviceService.unregister as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  settings.mockResolvedValue({authorizationStatus: AUTHORIZED});
  request.mockResolvedValue({authorizationStatus: AUTHORIZED});
  getToken.mockResolvedValue('fcm-token');
  register.mockResolvedValue({});
  unregister.mockResolvedValue(undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('registrarDispositivo', () => {
  test('con permiso ya dado registra sin abrir el diálogo', async () => {
    const res = await registrarDispositivo('en');

    expect(res).toEqual({ok: true, token: 'fcm-token'});
    expect(request).not.toHaveBeenCalled();
    expect(register).toHaveBeenCalledWith({
      token: 'fcm-token',
      platform: 'ios',
      timezone: zonaHoraria(),
      locale: 'en',
    });
  });

  test('si ya lo negó, no insiste en el arranque', async () => {
    settings.mockResolvedValue({authorizationStatus: DENIED});

    const res = await registrarDispositivo('es');

    expect(res).toEqual({ok: false, motivo: 'sin-permiso'});
    expect(request).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
  });

  test('si nunca se le preguntó, se le pregunta aunque pedir=false', async () => {
    settings.mockResolvedValue({authorizationStatus: NOT_DETERMINED});

    const res = await registrarDispositivo('es');

    expect(request).toHaveBeenCalledTimes(1);
    expect(res.ok).toBe(true);
  });

  test('con pedir=true pregunta aunque antes lo negara', async () => {
    settings.mockResolvedValue({authorizationStatus: DENIED});
    request.mockResolvedValue({authorizationStatus: DENIED});

    const res = await registrarDispositivo('es', {pedir: true});

    expect(request).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ok: false, motivo: 'sin-permiso'});
  });

  test('sin token de FCM no llama al backend', async () => {
    getToken.mockRejectedValue(new Error('apns'));

    const res = await registrarDispositivo('es');

    expect(res).toEqual({ok: false, motivo: 'sin-token'});
    expect(register).not.toHaveBeenCalled();
  });

  test('si el backend falla no rompe: devuelve el motivo', async () => {
    register.mockRejectedValue(new Error('500'));

    await expect(registrarDispositivo('es')).resolves.toEqual({ok: false, motivo: 'backend'});
  });
});

describe('permisos', () => {
  test('provisional cuenta como concedido', async () => {
    request.mockResolvedValue({authorizationStatus: 2});
    settings.mockResolvedValue({authorizationStatus: 2});
    expect(await pedirPermiso()).toBe(true);
    expect(await tienePermiso()).toBe(true);
  });

  test('un fallo del sistema cuenta como no concedido', async () => {
    request.mockRejectedValue(new Error('x'));
    settings.mockRejectedValue(new Error('x'));
    expect(await pedirPermiso()).toBe(false);
    expect(await tienePermiso()).toBe(false);
  });
});

describe('darDeBajaDispositivo', () => {
  test('da de baja el token actual', async () => {
    await darDeBajaDispositivo();
    expect(unregister).toHaveBeenCalledWith('fcm-token');
  });

  test('sin red no lanza', async () => {
    unregister.mockRejectedValue(new Error('offline'));
    await expect(darDeBajaDispositivo()).resolves.toBeUndefined();
  });
});

describe('escucharPush', () => {
  const handler = (fn: jest.Mock) => fn.mock.calls[fn.mock.calls.length - 1][1];

  test('pinta el aviso que llega con la app abierta', async () => {
    escucharPush('es');
    await handler(messaging.onMessage as jest.Mock)({
      notification: {title: 'Buenos días', body: 'Tu momento'},
      data: {k: 'v'},
    });

    expect(notifee.displayNotification).toHaveBeenCalledWith(
      expect.objectContaining({title: 'Buenos días', body: 'Tu momento', data: {k: 'v'}}),
    );
  });

  test('ignora mensajes sin título ni cuerpo', async () => {
    escucharPush('es');
    await handler(messaging.onMessage as jest.Mock)({data: {silent: '1'}});
    expect(notifee.displayNotification).not.toHaveBeenCalled();
  });

  test('reenvía al backend el token rotado', async () => {
    escucharPush('en');
    await handler(messaging.onTokenRefresh as jest.Mock)('nuevo-token');
    expect(register).toHaveBeenCalledWith(expect.objectContaining({token: 'nuevo-token', locale: 'en'}));
  });

  test('abrir la notificación entrega sus datos', () => {
    const onAbrir = jest.fn();
    escucharPush('es', onAbrir);
    handler(messaging.onNotificationOpenedApp as jest.Mock)({data: {screen: 'home'}});
    expect(onAbrir).toHaveBeenCalledWith({screen: 'home'});
  });

  test('la función de limpieza desengancha los tres listeners', () => {
    const offs = [jest.fn(), jest.fn(), jest.fn()];
    (messaging.onMessage as jest.Mock).mockReturnValueOnce(offs[0]);
    (messaging.onTokenRefresh as jest.Mock).mockReturnValueOnce(offs[1]);
    (messaging.onNotificationOpenedApp as jest.Mock).mockReturnValueOnce(offs[2]);

    escucharPush('es')();

    offs.forEach(off => expect(off).toHaveBeenCalledTimes(1));
  });
});
