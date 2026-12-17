import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Notifications from '@/app/main/notifications';

const mockFetch = jest.fn();
const mockClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/contexts/AuthContexts', () => ({ useAuth: () => ({ user: { id: 'user' } }) }));
jest.mock('@/services/notificationsService', () => ({ fetchNotifications: (...args: unknown[]) => mockFetch(...args), markAllNotificationsRead: jest.fn(async () => ({})) }));
jest.mock('@/components/screenWrapper', () => ({ children }: { children: React.ReactNode }) => children);
jest.mock('@/components/Header', () => () => null);
jest.mock('@/components/Notification', () => ({ item }: { item: { title: string } }) => require('react').createElement(require('react-native').Text, null, item.title));

beforeEach(() => { mockFetch.mockReset(); mockClient.clear(); });

test('loads a second page using the cursor returned by the first page', async () => {
  const cursor = { created_at: '2026-01-01', id: 'first' };
  mockFetch.mockImplementation(async (_userId, pageCursor) => pageCursor
    ? { success: true, data: { items: [{ id: 'second', title: 'Older notification' }], nextCursor: null } }
    : { success: true, data: { items: [{ id: 'first', title: 'Recent notification' }], nextCursor: cursor } });
  render(<QueryClientProvider client={mockClient}><Notifications /></QueryClientProvider>);
  expect(await screen.findByText('Recent notification')).toBeTruthy();
  fireEvent(screen.getByLabelText('Notifications'), 'onEndReached');
  expect(await screen.findByText('Older notification')).toBeTruthy();
  await waitFor(() => expect(mockFetch).toHaveBeenCalledWith('user', cursor));
});
