import {AppState} from 'react-native';
import {renderHook} from '@testing-library/react-native';
import {useAppForeground} from '../src/hooks/useAppForeground';

describe('useAppForeground', () => {
  let listener: (s: string) => void;
  const remove = jest.fn();

  beforeEach(() => {
    remove.mockClear();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, fn: any) => {
      listener = fn;
      return {remove} as any;
    });
    (AppState as any).currentState = 'active';
  });

  afterEach(() => jest.restoreAllMocks());

  test('llama al volver de segundo plano', () => {
    const cb = jest.fn();
    renderHook(() => useAppForeground(cb));

    listener('background');
    listener('active');

    expect(cb).toHaveBeenCalledTimes(1);
  });

  test('también al volver de inactive (centro de control en iOS)', () => {
    const cb = jest.fn();
    renderHook(() => useAppForeground(cb));

    listener('inactive');
    listener('active');

    expect(cb).toHaveBeenCalledTimes(1);
  });

  test('no llama si ya estaba activa', () => {
    const cb = jest.fn();
    renderHook(() => useAppForeground(cb));

    listener('active');

    expect(cb).not.toHaveBeenCalled();
  });

  test('usa el callback más reciente sin re-suscribirse', () => {
    const first = jest.fn();
    const second = jest.fn();
    const {rerender} = renderHook(({cb}: {cb: () => void}) => useAppForeground(cb), {initialProps: {cb: first}});
    rerender({cb: second});

    listener('background');
    listener('active');

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    // Re-suscribirse implicaría limpiar la suscripción anterior.
    expect(remove).not.toHaveBeenCalled();
  });

  test('se desuscribe al desmontar', () => {
    const {unmount} = renderHook(() => useAppForeground(jest.fn()));
    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
