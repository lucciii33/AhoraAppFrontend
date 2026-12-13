import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import ChatScreen from '../../src/screens/ChatScreen';
import {conversationService} from '../../src/api/contentService';
import {makeNav, setAuth} from '../helpers';

jest.mock('../../src/context/AuthContext', () => require('../helpers').authMock);
jest.mock('../../src/api/contentService');

const svc = conversationService as jest.Mocked<typeof conversationService>;

const convo = (id: string, title = 'Sobre el miedo', messages: any[] = []) => ({
  _id: id,
  title,
  messages,
  lastMessageAt: new Date().toISOString(),
});

let nav: ReturnType<typeof makeNav>;

beforeEach(() => {
  jest.clearAllMocks();
  setAuth();
  nav = makeNav();
  svc.list.mockResolvedValue([{_id: 'c1', title: 'Sobre el miedo', preview: '', lastMessageAt: ''}]);
  svc.get.mockResolvedValue(
    convo('c1', 'Sobre el miedo', [
      {role: 'user', text: 'Tengo miedo'},
      {role: 'companion', text: 'Estoy contigo'},
    ]),
  );
  svc.create.mockResolvedValue(convo('nueva', 'Nueva conversación'));
  svc.send.mockResolvedValue({
    conversationId: 'c1',
    title: 'Título nuevo',
    reply: {role: 'companion', text: 'Respuesta del compañero'},
  });
});

const networkError = () => Object.assign(new Error('Network Error'), {response: undefined});
const httpError = (status: number) => Object.assign(new Error('x'), {response: {status}});

describe('qué conversación abre', () => {
  test('como pestaña abre la última conversación', async () => {
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    await screen.findByText('Estoy contigo');
    expect(svc.list).toHaveBeenCalledWith(1);
    expect(svc.get).toHaveBeenCalledWith('c1');
    expect(screen.getByTestId('chat-title')).toHaveTextContent('Sobre el miedo');
    expect(screen.getByTestId('chat-message-user-0')).toBeTruthy();
    expect(screen.getByTestId('chat-message-bot-1')).toBeTruthy();
  });

  test('sin conversaciones previas crea una', async () => {
    svc.list.mockResolvedValue([]);
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    await waitFor(() => expect(svc.create).toHaveBeenCalled());
    expect(svc.get).not.toHaveBeenCalled();
  });

  test('con conversationId abre esa', async () => {
    render(<ChatScreen navigation={nav} route={{params: {conversationId: 'c9', title: 'X'}}} />);
    await waitFor(() => expect(svc.get).toHaveBeenCalledWith('c9'));
    expect(svc.list).not.toHaveBeenCalled();
  });

  test('con new:true crea una nueva aunque haya otras', async () => {
    render(<ChatScreen navigation={nav} route={{params: {new: true}}} />);
    await waitFor(() => expect(svc.create).toHaveBeenCalled());
    expect(svc.list).not.toHaveBeenCalled();
  });

  test('"Nueva conversación" se muestra como "Compañero"', async () => {
    render(<ChatScreen navigation={nav} route={{params: {new: true}}} />);
    await waitFor(() => expect(svc.create).toHaveBeenCalled());
    expect(screen.getByTestId('chat-title')).toHaveTextContent('Compañero');
  });

  test('sin servidor explica que no hay conexión', async () => {
    svc.list.mockRejectedValue(networkError());
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    expect(await screen.findByTestId('chat-error')).toHaveTextContent(
      'Sin conexión con el servidor. ¿Está encendido el backend?',
    );
  });

  test.each([401, 403])('un %s se explica como sesión caducada', async status => {
    svc.list.mockRejectedValue(httpError(status));
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    expect(await screen.findByTestId('chat-error')).toHaveTextContent(/Tu sesión caducó/);
  });

  test('otro error del servidor da un mensaje genérico', async () => {
    svc.list.mockRejectedValue(httpError(500));
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    expect(await screen.findByTestId('chat-error')).toHaveTextContent(/Algo salió mal/);
  });
});

describe('enviar', () => {
  async function ready() {
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    await screen.findByText('Estoy contigo');
  }

  test('manda el texto, pinta la respuesta y actualiza el título', async () => {
    await ready();
    fireEvent.changeText(screen.getByTestId('chat-input'), '  Hola  ');
    fireEvent.press(screen.getByTestId('chat-send'));

    expect(svc.send).toHaveBeenCalledWith('c1', 'Hola');
    expect(screen.getByTestId('chat-message-user-2')).toHaveTextContent('Hola');
    expect(screen.getByTestId('chat-input').props.value).toBe('');
    await screen.findByText('Respuesta del compañero');
    expect(screen.getByTestId('chat-title')).toHaveTextContent('Título nuevo');
  });

  test('no envía vacío ni solo espacios', async () => {
    await ready();
    fireEvent.changeText(screen.getByTestId('chat-input'), '   ');
    fireEvent.press(screen.getByTestId('chat-send'));
    expect(svc.send).not.toHaveBeenCalled();
  });

  test('si falla, quita el mensaje y devuelve el texto al campo', async () => {
    svc.send.mockRejectedValueOnce(httpError(500));
    await ready();
    fireEvent.changeText(screen.getByTestId('chat-input'), 'Se perderá?');
    fireEvent.press(screen.getByTestId('chat-send'));

    await screen.findByTestId('chat-error');
    expect(screen.queryByTestId('chat-message-user-2')).toBeNull();
    expect(screen.getByTestId('chat-input').props.value).toBe('Se perderá?');
  });

  test('enviar de nuevo limpia el error anterior', async () => {
    svc.send.mockRejectedValueOnce(httpError(500));
    await ready();
    fireEvent.changeText(screen.getByTestId('chat-input'), 'uno');
    fireEvent.press(screen.getByTestId('chat-send'));
    await screen.findByTestId('chat-error');

    fireEvent.press(screen.getByTestId('chat-send'));
    await screen.findByText('Respuesta del compañero');
    expect(screen.queryByTestId('chat-error')).toBeNull();
  });

  test('si la conversación no llegó a cargar, la crea al enviar', async () => {
    svc.list.mockRejectedValueOnce(networkError());
    svc.create.mockResolvedValueOnce(convo('al-vuelo'));
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    await screen.findByTestId('chat-error');

    fireEvent.changeText(screen.getByTestId('chat-input'), 'Hola');
    fireEvent.press(screen.getByTestId('chat-send'));
    await waitFor(() => expect(svc.send).toHaveBeenCalledWith('al-vuelo', 'Hola'));
  });
});

describe('navegación', () => {
  test('como pestaña, atrás vuelve a Hoy', async () => {
    const switchTab = jest.fn();
    render(<ChatScreen navigation={nav} switchTab={switchTab} />);
    fireEvent.press(screen.getByTestId('chat-back'));
    expect(switchTab).toHaveBeenCalledWith('home');
    await waitFor(() => expect(svc.get).toHaveBeenCalled());
  });

  test('apilada, atrás hace goBack', async () => {
    render(<ChatScreen navigation={nav} route={{params: {conversationId: 'c1'}}} />);
    fireEvent.press(screen.getByTestId('chat-back'));
    expect(nav.goBack).toHaveBeenCalled();
    await waitFor(() => expect(svc.get).toHaveBeenCalled());
  });

  test('el icono de lista abre el historial', async () => {
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    fireEvent.press(screen.getByTestId('chat-list'));
    expect(nav.navigate).toHaveBeenCalledWith('Chats');
    await waitFor(() => expect(svc.get).toHaveBeenCalled());
  });
});

describe('tarjeta de ayuda en crisis', () => {
  const {Linking} = require('react-native');
  const help = {
    country: 'PT',
    countryName: 'Portugal',
    lines: [
      {number: '1411', display: '1411', label: 'Línea de prevención del suicidio'},
      {number: '112', display: '112', label: 'Emergencias'},
    ],
    link: {
      url: 'https://findahelpline.com/es-ES/countries/pt/topics/suicidal-thoughts',
      label: 'Más líneas de ayuda en Portugal',
    },
  };

  beforeEach(() => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  });

  test('una respuesta de crisis trae la tarjeta con sus números y el enlace', async () => {
    svc.send.mockResolvedValue({
      conversationId: 'c1',
      title: 't',
      reply: {role: 'companion', text: 'Estoy aquí contigo', help},
    });
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    await screen.findByText('Estoy contigo');
    fireEvent.changeText(screen.getByTestId('chat-input'), 'no quiero estar más en este mundo');
    fireEvent.press(screen.getByTestId('chat-send'));

    await screen.findByTestId('help-card');
    expect(screen.getByText('1411')).toBeTruthy();
    expect(screen.getByText('Línea de prevención del suicidio')).toBeTruthy();
    expect(screen.getByText('Más líneas de ayuda en Portugal')).toBeTruthy();
  });

  test('cada número llama por teléfono y el enlace abre findahelpline', async () => {
    svc.get.mockResolvedValue(
      convo('c1', 'x', [
        {role: 'user', text: 'me quiero morir'},
        {role: 'companion', text: 'Estoy aquí contigo', help},
      ]),
    );
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    await screen.findByTestId('help-card');

    fireEvent.press(screen.getByTestId('help-call-1411'));
    expect(Linking.openURL).toHaveBeenCalledWith('tel:1411');
    fireEvent.press(screen.getByTestId('help-call-112'));
    expect(Linking.openURL).toHaveBeenCalledWith('tel:112');
    fireEvent.press(screen.getByTestId('help-link'));
    expect(Linking.openURL).toHaveBeenCalledWith(help.link.url);
  });

  test('al reabrir la conversación la tarjeta sigue ahí', async () => {
    svc.get.mockResolvedValue(
      convo('c1', 'x', [
        {role: 'user', text: 'me quiero morir'},
        {role: 'companion', text: 'Estoy aquí contigo', help},
      ]),
    );
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    expect(await screen.findByTestId('help-card')).toBeTruthy();
  });

  test('sin crisis no hay tarjeta', async () => {
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    await screen.findByText('Estoy contigo');
    expect(screen.queryByTestId('help-card')).toBeNull();
  });

  test('en inglés', async () => {
    setAuth({locale: 'en'});
    svc.get.mockResolvedValue(
      convo('c1', 'x', [{role: 'companion', text: "I'm here", help: {...help, link: undefined}}]),
    );
    render(<ChatScreen navigation={nav} switchTab={jest.fn()} />);
    await screen.findByTestId('help-card');
    expect(screen.getByText("You don't have to go through this alone")).toBeTruthy();
    expect(screen.queryByTestId('help-link')).toBeNull();
  });
});
