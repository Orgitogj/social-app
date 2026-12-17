import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PostDetails from '@/app/main/postDetails';

const mockCreate = jest.fn();
const mockRemove = jest.fn();
const mockFetch = jest.fn();
const mockComments = jest.fn();
const mockBack = jest.fn();
let mockCommentId: string | undefined;
const mockChannel = { on: jest.fn(), subscribe: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, push: jest.fn() }), useLocalSearchParams: () => ({ postId: 'post-id', commentId: mockCommentId }) }));
jest.mock('@/contexts/AuthContexts', () => ({ useAuth: () => ({ user: { id: 'user-id', name: 'User' } }) }));
jest.mock('@/services/postService', () => ({ fetchPostDetails: (...args: unknown[]) => mockFetch(...args), fetchPostComments: (...args: unknown[]) => mockComments(...args), createComment: (...args: unknown[]) => mockCreate(...args), removeComment: (...args: unknown[]) => mockRemove(...args), removePost: jest.fn() }));
jest.mock('@/services/userService', () => ({ getUserData: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: { channel: () => mockChannel, removeChannel: jest.fn() } }));
jest.mock('@/components/PostCard', () => () => null);
jest.mock('@/components/CommentItem', () => ({ item, onDelete, highlight }: { item: { id: string; text: string }; onDelete: (item: { id: string }) => void; highlight: boolean }) => require('react').createElement(require('react-native').Text, { onPress: () => onDelete(item), accessibilityState: { selected: highlight } }, item.text));
jest.mock('@/components/BackButton', () => () => null);
jest.mock('@/assets/icons', () => () => null);

beforeEach(() => {
  jest.clearAllMocks();
  mockCommentId = undefined;
  mockChannel.on.mockReturnValue(mockChannel);
  mockChannel.subscribe.mockReturnValue(mockChannel);
  mockFetch.mockResolvedValue({ success: true, data: { id: 'post-id', userId: 'author-id', body: 'Post', comments: [] } });
  mockComments.mockResolvedValue({ success: true, data: { items: [], nextCursor: null } });
});

test('finds and highlights a linked comment on an older page', async () => {
  mockCommentId = 'second';
  const cursor = { created_at: '2026-01-01', id: 'first' };
  mockComments.mockImplementation(async (_postId, pageCursor) => pageCursor
    ? { success: true, data: { items: [{ id: 'second', userId: 'user-id', text: 'Linked comment', created_at: '2025-01-01' }], nextCursor: null } }
    : { success: true, data: { items: [{ id: 'first', userId: 'user-id', text: 'Recent comment', created_at: cursor.created_at }], nextCursor: cursor } });
  renderDetails();
  const target = await screen.findByText('Linked comment');
  expect(target.props.accessibilityState.selected).toBe(true);
  expect(mockComments).toHaveBeenCalledWith('post-id', cursor);
});

test('reports when the linked comment is no longer available', async () => {
  mockCommentId = 'missing';
  renderDetails();
  expect(await screen.findByText('That comment is no longer available.')).toBeTruthy();
});

test('limits automatic searching and lets the user continue', async () => {
  mockCommentId = 'missing';
  mockComments.mockImplementation(async (_postId, cursor) => {
    const page = cursor ? Number(cursor.id) + 1 : 0;
    return { success: true, data: { items: [{ id: String(page), userId: 'user-id', text: `Comment ${page}`, created_at: '2026-01-01' }], nextCursor: { id: String(page), created_at: '2026-01-01' } } };
  });
  renderDetails();
  expect(await screen.findByText('Continue searching comments', {}, { timeout: 5000 })).toBeTruthy();
  expect(mockComments).toHaveBeenCalledTimes(11);
  fireEvent.press(screen.getByLabelText('Load more comments'));
  expect(await screen.findByText('Comment 11')).toBeTruthy();
});

function renderDetails() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={client}><PostDetails /></QueryClientProvider>);
}

test('shows a comment after a successful Supabase insert', async () => {
  mockCreate.mockImplementation(async () => {
    const comment = { id: 'comment-id', userId: 'user-id', postId: 'post-id', text: 'Hello', created_at: '2026-01-01' };
    mockComments.mockResolvedValue({ success: true, data: { items: [comment], nextCursor: null } });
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

test('loads older comments using the previous page cursor', async () => {
  const cursor = { created_at: '2026-01-01T00:00:00Z', id: 'first' };
  mockComments.mockImplementation(async (_postId, pageCursor) => pageCursor
    ? { success: true, data: { items: [{ id: 'second', userId: 'user-id', text: 'Older comment', created_at: '2025-01-01' }], nextCursor: null } }
    : { success: true, data: { items: [{ id: 'first', userId: 'user-id', text: 'Recent comment', created_at: cursor.created_at }], nextCursor: cursor } });
  renderDetails();
  expect(await screen.findByText('Recent comment')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Load more comments'));
  expect(await screen.findByText('Older comment')).toBeTruthy();
  expect(mockComments).toHaveBeenCalledWith('post-id', cursor);
  expect(screen.queryByLabelText('Load more comments')).toBeNull();
});

test('retries a failed older-comments request without losing the current page', async () => {
  const cursor = { created_at: '2026-01-01', id: 'first' };
  mockComments.mockResolvedValueOnce({ success: true, data: { items: [{ id: 'first', userId: 'user-id', text: 'Recent comment', created_at: cursor.created_at }], nextCursor: cursor } })
    .mockResolvedValueOnce({ success: false, error: { message: 'Offline' } })
    .mockResolvedValueOnce({ success: true, data: { items: [{ id: 'second', userId: 'user-id', text: 'Older comment', created_at: '2025-01-01' }], nextCursor: null } });
  renderDetails();
  expect(await screen.findByText('Recent comment')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Load more comments'));
  expect(await screen.findByText('Could not load more comments.')).toBeTruthy();
  expect(screen.getByText('Recent comment')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Load more comments'));
  expect(await screen.findByText('Older comment')).toBeTruthy();
});

test('removes a deleted comment from a loaded older page', async () => {
  const cursor = { created_at: '2026-01-01', id: 'first' };
  mockComments.mockImplementation(async (_postId, pageCursor) => pageCursor
    ? { success: true, data: { items: [{ id: 'second', userId: 'user-id', text: 'Older comment', created_at: '2025-01-01' }], nextCursor: null } }
    : { success: true, data: { items: [{ id: 'first', userId: 'user-id', text: 'Recent comment', created_at: cursor.created_at }], nextCursor: cursor } });
  mockRemove.mockImplementation(async () => {
    mockComments.mockImplementation(async () => ({ success: true, data: { items: [{ id: 'first', userId: 'user-id', text: 'Recent comment', created_at: cursor.created_at }], nextCursor: null } }));
    return { error: null };
  });
  renderDetails();
  await screen.findByText('Recent comment');
  fireEvent.press(screen.getByLabelText('Load more comments'));
  fireEvent.press(await screen.findByText('Older comment'));
  await waitFor(() => expect(screen.queryByText('Older comment')).toBeNull());
  expect(mockRemove).toHaveBeenCalledWith('second');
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
