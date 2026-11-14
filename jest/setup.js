/* eslint-env jest */
// Mocks de los módulos nativos. En Jest no hay iPhone: sin esto, importar
// cualquier pantalla revienta al buscar el módulo nativo que no existe.

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

// El SVG no aporta nada a las pruebas de comportamiento: se pinta como View.
jest.mock('react-native-svg', () => {
  const React = require('react');
  const {View} = require('react-native');
  const Stub = ({children, testID}) => React.createElement(View, {testID}, children);
  return new Proxy(
    {__esModule: true, default: Stub},
    {get: (target, key) => (key in target ? target[key] : Stub)},
  );
});

jest.mock('@react-native-firebase/messaging', () => ({
  getMessaging: jest.fn(() => ({})),
  getToken: jest.fn(() => Promise.resolve('fcm-token')),
  onMessage: jest.fn(() => jest.fn()),
  onTokenRefresh: jest.fn(() => jest.fn()),
  onNotificationOpenedApp: jest.fn(() => jest.fn()),
  getInitialNotification: jest.fn(() => Promise.resolve(null)),
  registerDeviceForRemoteMessages: jest.fn(() => Promise.resolve()),
  isDeviceRegisteredForRemoteMessages: jest.fn(() => true),
}));

jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    requestPermission: jest.fn(() => Promise.resolve({authorizationStatus: 1})),
    getNotificationSettings: jest.fn(() => Promise.resolve({authorizationStatus: 1})),
    createChannel: jest.fn(() => Promise.resolve('ahora-recordatorios')),
    displayNotification: jest.fn(() => Promise.resolve()),
  },
  AuthorizationStatus: {NOT_DETERMINED: -1, DENIED: 0, AUTHORIZED: 1, PROVISIONAL: 2},
  AndroidImportance: {HIGH: 4},
}));
