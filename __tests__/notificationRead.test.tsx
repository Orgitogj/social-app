import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Notification from '@/components/Notification';
import type { Notification as NotificationItem } from '@/types/domain';

const mockMarkRead = jest.fn();
const mockInvalidate = jest.fn();
const mockPush = jest.fn();
jest.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: mockInvalidate }) }));
jest.mock('@/services/notificationsService', () => ({ markNotificationRead: (...args: unknown[]) => mockMarkRead(...args) }));
jest.mock('@/components/Avatar', () => () => null);

const notification: NotificationItem = { id: 'notification', receiverId: 'user', type: 'comment', title: 'New comment', dedupe_key: 'notification', data: {}, created_at: '2026-01-01' };
beforeEach(() => { jest.clearAllMocks(); mockMarkRead.mockResolvedValue({ error: null }); });

test('marks only the opened notification read and refreshes the badge and list', async () => {
  render(<Notification item={notification} router={{ push: mockPush }} />);
  expect(mockMarkRead).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('New comment, unread'));
  await waitFor(() => expect(mockInvalidate).toHaveBeenCalledTimes(2));
  expect(mockMarkRead).toHaveBeenCalledWith('notification');
  expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ['notifications', 'unreadCount'] });
  expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ['notifications', 'list'] });
});

test('leaves the badge unchanged when marking the notification fails', async () => {
  mockMarkRead.mockResolvedValue({ error: { message: 'offline' } });
  render(<Notification item={notification} router={{ push: mockPush }} />);
  fireEvent.press(screen.getByLabelText('New comment, unread'));
  await waitFor(() => expect(mockMarkRead).toHaveBeenCalled());
  expect(mockInvalidate).not.toHaveBeenCalled();
});

test('does not write again for an already-read notification', () => {
  render(<Notification item={{ ...notification, read_at: '2026-01-02' }} router={{ push: mockPush }} />);
  fireEvent.press(screen.getByLabelText('New comment'));
  expect(mockMarkRead).not.toHaveBeenCalled();
});
