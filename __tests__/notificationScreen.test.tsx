import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Notifications from '@/app/main/notifications';

const mockRefetch = jest.fn();
const mockFetchNext = jest.fn();
let mockQuery: Record<string, unknown>;

jest.mock('@tanstack/react-query', () => ({ useInfiniteQuery: () => mockQuery, useQueryClient: () => ({ invalidateQueries: jest.fn() }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/contexts/AuthContexts', () => ({ useAuth: () => ({ user: { id: 'user' } }) }));
jest.mock('@/services/notificationsService', () => ({ fetchNotifications: jest.fn(), markAllNotificationsRead: jest.fn(async () => ({})) }));
jest.mock('@/components/screenWrapper', () => ({ children }: { children: React.ReactNode }) => children);
jest.mock('@/components/Header', () => () => null);
jest.mock('@/components/Notification', () => ({ item }: { item: { title: string } }) => require('react').createElement(require('react-native').Text, null, item.title));

beforeEach(() => {
  jest.clearAllMocks();
  mockQuery = { data: undefined, isLoading: false, isError: true, isFetching: false, isFetchingNextPage: false, isFetchNextPageError: false, hasNextPage: false, refetch: mockRefetch, fetchNextPage: mockFetchNext };
});

test('offers an initial retry instead of showing an empty list', () => {
  render(<Notifications />);
  expect(screen.queryByText('No notifications yet')).toBeNull();
  fireEvent.press(screen.getByText('Could not load notifications. Tap to retry.'));
  expect(mockRefetch).toHaveBeenCalledTimes(1);
});

test('keeps loaded notifications when an older page fails and retries on request', () => {
  mockQuery = { ...mockQuery, data: { pages: [{ items: [{ id: 'one', title: 'Recent notification' }] }] }, hasNextPage: true, isFetchNextPageError: true };
  render(<Notifications />);
  expect(screen.getByText('Recent notification')).toBeTruthy();
  fireEvent(screen.getByLabelText('Notifications'), 'onEndReached');
  expect(mockFetchNext).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Could not load older notifications. Tap to retry.'));
  expect(mockFetchNext).toHaveBeenCalledTimes(1);
});

test('renders a notification only once when pages overlap', () => {
  mockQuery = { ...mockQuery, data: { pages: [{ items: [{ id: 'one', title: 'Recent notification' }] }, { items: [{ id: 'one', title: 'Recent notification' }, { id: 'two', title: 'Older notification' }] }] }, isError: false };
  render(<Notifications />);
  expect(screen.getAllByText('Recent notification')).toHaveLength(1);
  expect(screen.getByText('Older notification')).toBeTruthy();
});
