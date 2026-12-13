import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PostDetails from '@/app/main/postDetails';

const mockCreate = jest.fn();
const mockFetch = jest.fn();
const mockComments = jest.fn();
const mockBack = jest.fn();
const mockChannel = { on: jest.fn(), subscribe: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, push: jest.fn() }), useLocalSearchParams: () => ({ postId: 'post-id' }) }));
jest.mock('@/contexts/AuthContexts', () => ({ useAuth: () => ({ user: { id: 'user-id', name: 'User' } }) }));
jest.mock('@/services/postService', () => ({ fetchPostDetails: (...args: unknown[]) => mockFetch(...args), fetchPostComments: (...args: unknown[]) => mockComments(...args), createComment: (...args: unknown[]) => mockCreate(...args), removeComment: jest.fn(), removePost: jest.fn() }));
jest.mock('@/services/userService', () => ({ getUserData: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: { channel: () => mockChannel, removeChannel: jest.fn() } }));
jest.mock('@/components/PostCard', () => () => null);
jest.mock('@/components/CommentItem', () => ({ item }: { item: { text: string } }) => require('react').createElement(require('react-native').Text, null, item.text));
jest.mock('@/components/BackButton', () => () => null);
jest.mock('@/assets/icons', () => () => null);

beforeEach(() => {
  jest.clearAllMocks();
  mockChannel.on.mockReturnValue(mockChannel);
  mockChannel.subscribe.mockReturnValue(mockChannel);
  mockFetch.mockResolvedValue({ success: true, data: { id: 'post-id', userId: 'author-id', body: 'Post', comments: [] } });
  mockComments.mockResolvedValue({ success: true, data: [] });
});

function renderDetails() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={client}><PostDetails /></QueryClientProvider>);
}

test('shows a comment after a successful Supabase insert', async () => {
  mockCreate.mockImplementation(async () => {
    const comment = { id: 'comment-id', userId: 'user-id', postId: 'post-id', text: 'Hello', created_at: '2026-01-01' };
    mockComments.mockResolvedValue({ success: true, data: [comment] });
    return { data: comment, error: null };
  });
  const alert = jest.spyOn(Alert, 'alert');
  renderDetails();
  fireEvent.changeText(await screen.findByPlaceholderText('Type comment', {}, { timeout: 5000 }), 'Hello');
  fireEvent.press(screen.getByLabelText('Send comment'));
  expect(await screen.findByText('Hello')).toBeTruthy();
  expect(alert).not.toHaveBeenCalled();
  alert.mockRestore();
});

test('shows an error when a comment insert fails', async () => {
  mockCreate.mockResolvedValue({ data: null, error: { message: 'failed' } });
  const alert = jest.spyOn(Alert, 'alert');
  renderDetails();
  fireEvent.changeText(await screen.findByPlaceholderText('Type comment', {}, { timeout: 5000 }), 'Hello');
  fireEvent.press(screen.getByLabelText('Send comment'));
  await waitFor(() => expect(alert).toHaveBeenCalledWith('Comment', 'Could not add comment.'));
  alert.mockRestore();
});
