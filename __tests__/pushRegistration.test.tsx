import { Platform } from 'react-native';
import { renderHook } from '@testing-library/react-native';
import { usePushRegistration } from '@/hooks/usePushRegistration';

const mockConfigure = jest.fn();
const mockRegister = jest.fn();
const mockRemove = jest.fn();
const mockSubscribe = jest.fn(() => ({ remove: mockRemove }));

jest.mock('@/services/pushService', () => ({ configureNotificationChannels: () => mockConfigure(), registerPushToken: () => mockRegister() }));
jest.mock('expo-notifications', () => ({ addPushTokenListener: () => mockSubscribe() }));

beforeEach(() => jest.clearAllMocks());

test('does not register native push listeners on web', () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'web');
  try {
    const hook = renderHook(() => usePushRegistration(true));
    expect(mockConfigure).not.toHaveBeenCalled();
    expect(mockRegister).not.toHaveBeenCalled();
    expect(mockSubscribe).not.toHaveBeenCalled();
    hook.unmount();
  } finally {
    platform.restore();
  }
});

test('registers and removes the push listener on native platforms', () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'ios');
  try {
    const hook = renderHook(() => usePushRegistration(true));
    expect(mockConfigure).toHaveBeenCalledTimes(1);
    expect(mockRegister).toHaveBeenCalledTimes(1);
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
    hook.unmount();
    expect(mockRemove).toHaveBeenCalledTimes(1);
  } finally {
    platform.restore();
  }
});
