import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient } from '@tanstack/react-query';
import RootLayout from '@/app/_layout';

const mockClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
const mockGetSession = jest.fn();
const mockGetUserData = jest.fn();
let mockAuthListener: (event: string, session: { user: { id: string } } | null) => void;
const mockChannel = { on: jest.fn(), subscribe: jest.fn() };

jest.mock('@/lib/queryClient', () => ({ get queryClient() { return mockClient; } }));
jest.mock('@/lib/supabase', () => ({ supabase: {
  auth: { getSession: () => mockGetSession(), onAuthStateChange: (callback: typeof mockAuthListener) => { mockAuthListener = callback; return { data: { subscription: { unsubscribe: jest.fn() } } }; } },
  channel: () => mockChannel, removeChannel: jest.fn(),
} }));
jest.mock('@/services/userService', () => ({ getUserData: (id: string) => mockGetUserData(id) }));
jest.mock('@/services/notificationsService', () => ({ fetchNotificationPreferences: jest.fn(async () => ({ success: true, data: { push_enabled: false } })), unreadNotificationCount: jest.fn(async () => ({ success: true, data: 0 })) }));
jest.mock('@/hooks/useChat', () => ({ useUnreadMessageCount: () => ({ data: 0 }) }));
jest.mock('@/hooks/usePushRegistration', () => ({ usePushRegistration: jest.fn() }));
jest.mock('@/hooks/useIncomingNavigation', () => ({ useIncomingNavigation: jest.fn() }));
jest.mock('expo-notifications', () => ({ setBadgeCountAsync: jest.fn(async () => true) }));
jest.mock('expo-router', () => {
  const React = require('react');
  const { Text } = require('react-native');
  const { useAuth } = require('@/contexts/AuthContexts');
  const Stack = () => {
    const { authUser, user } = useAuth();
    return React.createElement(Text, null, `${authUser?.id ?? 'signed-out'}:${user?.id ?? 'no-profile'}`);
  };
  Stack.Screen = () => null;
  return { Stack, useRouter: () => ({ replace: jest.fn() }), useSegments: () => ['main'] };
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockClient.clear();
  mockChannel.on.mockReturnValue(mockChannel);
  mockChannel.subscribe.mockReturnValue(mockChannel);
  mockGetSession.mockReturnValue(new Promise(() => {}));
});

test('clears the previous profile and query cache before showing another account', async () => {
  const secondProfile = deferred<{ success: true; data: { id: string; name: string } }>();
  mockGetUserData.mockImplementation((id: string) => id === 'first' ? Promise.resolve({ success: true, data: { id, name: 'First' } }) : secondProfile.promise);
  render(<RootLayout />);
  await act(async () => { mockAuthListener('SIGNED_IN', { user: { id: 'first' } }); });
  expect(await screen.findByText('first:first')).toBeTruthy();
  mockClient.setQueryData(['private'], 'first account data');
  await act(async () => { mockAuthListener('SIGNED_IN', { user: { id: 'second' } }); });
  expect(mockClient.getQueryData(['private'])).toBeUndefined();
  expect(screen.queryByText('first:first')).toBeNull();
  await act(async () => { secondProfile.resolve({ success: true, data: { id: 'second', name: 'Second' } }); });
  expect(await screen.findByText('second:second')).toBeTruthy();
});

test('ignores an older initial session after a sign-out event', async () => {
  const initial = deferred<{ data: { session: { user: { id: string } } } }>();
  mockGetSession.mockReturnValue(initial.promise);
  render(<RootLayout />);
  await act(async () => { mockAuthListener('SIGNED_OUT', null); });
  expect(await screen.findByText('signed-out:no-profile')).toBeTruthy();
  await act(async () => { initial.resolve({ data: { session: { user: { id: 'old' } } } }); });
  expect(screen.getByText('signed-out:no-profile')).toBeTruthy();
  expect(mockGetUserData).not.toHaveBeenCalled();
});

test('ignores an older profile response after switching accounts', async () => {
  const firstProfile = deferred<{ success: true; data: { id: string; name: string } }>();
  mockGetUserData.mockImplementation((id: string) => id === 'first' ? firstProfile.promise : Promise.resolve({ success: true, data: { id, name: 'Second' } }));
  render(<RootLayout />);
  await act(async () => { mockAuthListener('SIGNED_IN', { user: { id: 'first' } }); mockAuthListener('SIGNED_IN', { user: { id: 'second' } }); });
  expect(await screen.findByText('second:second')).toBeTruthy();
  await act(async () => { firstProfile.resolve({ success: true, data: { id: 'first', name: 'First' } }); });
  await waitFor(() => expect(screen.getByText('second:second')).toBeTruthy());
});

test('does not restore a profile after signing out while it is loading', async () => {
  const profile = deferred<{ success: true; data: { id: string; name: string } }>();
  mockGetUserData.mockReturnValue(profile.promise);
  render(<RootLayout />);
  await act(async () => { mockAuthListener('SIGNED_IN', { user: { id: 'first' } }); mockAuthListener('SIGNED_OUT', null); });
  expect(await screen.findByText('signed-out:no-profile')).toBeTruthy();
  await act(async () => { profile.resolve({ success: true, data: { id: 'first', name: 'First' } }); });
  expect(screen.getByText('signed-out:no-profile')).toBeTruthy();
});

test('does not leave the application stuck loading if the profile request rejects', async () => {
  mockGetUserData.mockRejectedValue(new Error('offline'));
  render(<RootLayout />);
  await act(async () => { mockAuthListener('SIGNED_IN', { user: { id: 'first' } }); });
  expect(await screen.findByText('first:no-profile')).toBeTruthy();
});
