import React from 'react';
import {fireEvent, render, screen} from '@testing-library/react-native';
import WelcomeScreen from '../../src/screens/WelcomeScreen';
import {makeNav, setAuth} from '../helpers';

jest.mock('../../src/context/AuthContext', () => require('../helpers').authMock);

let nav: ReturnType<typeof makeNav>;

beforeEach(() => {
  setAuth({token: null, user: null});
  nav = makeNav();
});

test('"Comenzar" lleva al onboarding', () => {
  render(<WelcomeScreen navigation={nav} />);
  fireEvent.press(screen.getByTestId('welcome-start'));
  expect(nav.navigate).toHaveBeenCalledWith('Onboarding');
});

test('"Ya tengo una cuenta" salta directo al acceso', () => {
  render(<WelcomeScreen navigation={nav} />);
  fireEvent.press(screen.getByTestId('welcome-login'));
  expect(nav.navigate).toHaveBeenCalledWith('Auth');
});

test('respeta el idioma ya elegido', () => {
  setAuth({token: null, user: null, locale: 'en'});
  render(<WelcomeScreen navigation={nav} />);
  expect(screen.getByText('Start my path')).toBeTruthy();
  expect(screen.getByText('I already have an account')).toBeTruthy();
});
