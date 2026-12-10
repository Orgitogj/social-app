import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { usePostLike } from '@/hooks/usePosts';
import type { Post } from '@/types/domain';

const mockCreate = jest.fn();
jest.mock('@/services/postService', () => ({ createPostLike: (...args: unknown[]) => mockCreate(...args), removePostLike: jest.fn() }));
jest.mock('@/services/userService', () => ({ getUserData: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const post: Post = { id: 'post', userId: 'author', body: '', visibility: 'public', status: 'published', created_at: '2026-01-01', updated_at: '2026-01-01', liked: false, like_count: 2 };

test('shares the optimistic like state while the request is pending', async () => {
  let finish!: (value: { error: null }) => void;
  mockCreate.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const first = renderHook(() => usePostLike(post, 'viewer'), { wrapper });
  const second = renderHook(() => usePostLike(post, 'viewer'), { wrapper });
  let result!: Promise<void>;
  act(() => { result = first.result.current.setLiked(true); });
  await waitFor(() => expect(second.result.current.liked).toBe(true));
  expect(second.result.current.count).toBe(3);
  expect(second.result.current.pending).toBe(true);
  await act(async () => { finish({ error: null }); await result; });
  first.unmount();
  second.unmount();
  client.clear();
});

test('restores the server state when a like fails', async () => {
  mockCreate.mockResolvedValue({ error: { message: 'offline' } });
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: 0 } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const hook = renderHook(() => usePostLike(post, 'viewer'), { wrapper });
  await act(async () => { await expect(hook.result.current.setLiked(true)).rejects.toThrow('Could not update like'); });
  await waitFor(() => expect(hook.result.current.pending).toBe(false));
  expect(hook.result.current.liked).toBe(false);
  expect(hook.result.current.count).toBe(2);
  hook.unmount();
  client.clear();
});
