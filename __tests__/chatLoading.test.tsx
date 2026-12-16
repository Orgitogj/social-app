import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Chat from '@/app/main/chat';
import Messages from '@/app/main/messages';

const mockRefetch = jest.fn();
const mockFetchNext = jest.fn();
const mockConversationRefetch = jest.fn();
let mockChat: Record<string, unknown>;
let mockInbox: Record<string, unknown>;
let mockConversation: Record<string, unknown>;

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => ({ conversationId: 'conversation' }) }));
jest.mock('@tanstack/react-query', () => ({ useQuery: () => mockConversation }));
jest.mock('@/contexts/AuthContexts', () => ({ useAuth: () => ({ user: { id: 'user' } }) }));
jest.mock('@/hooks/useChat', () => ({ useConversation: () => mockChat, useConversations: () => mockInbox }));
jest.mock('@/services/chatService', () => ({ fetchConversation: jest.fn() }));
jest.mock('@/components/screenWrapper', () => ({ children }: { children: React.ReactNode }) => children);
jest.mock('@/components/BackButton', () => () => null);
jest.mock('@/components/Avatar', () => () => null);
jest.mock('@/components/chat/MessageComposer', () => ({ MessageComposer: () => require('react').createElement(require('react-native').Text, null, 'Composer') }));
jest.mock('@/components/chat/MessageBubble', () => ({ MessageBubble: ({ message }: { message: { text: string } }) => require('react').createElement(require('react-native').Text, null, message.text) }));
jest.mock('@/components/chat/ConversationRow', () => ({ ConversationRow: () => require('react').createElement(require('react-native').Text, null, 'Conversation row') }));

beforeEach(() => {
  jest.clearAllMocks();
  mockConversation = { data: { other_user: { name: 'Friend' } }, isLoading: false, isError: false, refetch: mockConversationRefetch };
  mockChat = { data: undefined, messages: [], presence: {}, isLoading: false, isError: true, isFetching: false, isFetchingNextPage: false, isFetchNextPageError: false, hasNextPage: false, refetch: mockRefetch, fetchNextPage: mockFetchNext };
  mockInbox = { data: undefined, conversations: [], isLoading: false, isError: true, isFetching: false, isFetchingNextPage: false, isFetchNextPageError: false, hasNextPage: false, refetch: mockRefetch, fetchNextPage: mockFetchNext };
});

test('offers a retry when messages fail and hides the composer until they load', () => {
  render(<Chat />);
  expect(screen.queryByText('Start the conversation.')).toBeNull();
  expect(screen.queryByText('Composer')).toBeNull();
  fireEvent.press(screen.getByText('Could not load messages. Tap to retry.'));
  expect(mockRefetch).toHaveBeenCalledTimes(1);
});

test('retries an unavailable conversation', () => {
  mockConversation = { data: undefined, isLoading: false, isError: true, refetch: mockConversationRefetch };
  render(<Chat />);
  fireEvent.press(screen.getByText('Could not load conversation. Tap to retry.'));
  expect(mockConversationRefetch).toHaveBeenCalledTimes(1);
});

test('preserves loaded messages and offers a retry for older messages', () => {
  mockChat = { ...mockChat, data: { pages: [] }, messages: [{ id: 'message', userId: 'user', text: 'Hello', created_at: '2026-01-01' }], isFetchNextPageError: true, hasNextPage: true };
  render(<Chat />);
  expect(screen.getByText('Hello')).toBeTruthy();
  expect(screen.getByText('Composer')).toBeTruthy();
  fireEvent.press(screen.getByText('Could not load older messages. Tap to retry.'));
  expect(mockFetchNext).toHaveBeenCalledTimes(1);
});

test('offers a retry when the inbox fails instead of showing an empty inbox', () => {
  render(<Messages />);
  expect(screen.queryByText('No conversations yet.')).toBeNull();
  fireEvent.press(screen.getByText('Could not load conversations. Tap to retry.'));
  expect(mockRefetch).toHaveBeenCalledTimes(1);
});

test('keeps loaded conversations visible when the next page fails', () => {
  mockInbox = { ...mockInbox, data: { pages: [] }, conversations: [{ id: 'conversation' }], isFetchNextPageError: true, hasNextPage: true };
  render(<Messages />);
  expect(screen.getByText('Conversation row')).toBeTruthy();
  fireEvent.press(screen.getByText('Could not load more conversations. Tap to retry.'));
  expect(mockFetchNext).toHaveBeenCalledTimes(1);
});
