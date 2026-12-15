import { fetchPostComments, fetchPosts } from '@/services/postService';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
jest.mock('@/services/imageService', () => ({ uploadFileWithProgress: jest.fn() }));

beforeEach(() => mockRpc.mockReset());

test('passes the timestamp and id cursor for the next feed page', async () => {
  mockRpc.mockResolvedValue({ data: [{ id: 'b', created_at: '2026-01-01T00:00:00Z' }, { id: 'a', created_at: '2026-01-01T00:00:00Z' }], error: null });
  const result = await fetchPosts(2, 'author', { created_at: '2026-02-01T00:00:00Z', id: 'cursor' });
  expect(mockRpc).toHaveBeenCalledWith('get_feed', { p_mode: 'all', p_user_id: 'author', p_limit: 2, p_before_time: '2026-02-01T00:00:00Z', p_before_id: 'cursor' });
  expect(result.success && result.data.nextCursor).toEqual({ created_at: '2026-01-01T00:00:00Z', id: 'a' });
});

test('ends pagination on a short page', async () => {
  mockRpc.mockResolvedValue({ data: [{ id: 'a', created_at: '2026-01-01T00:00:00Z' }], error: null });
  const result = await fetchPosts(2);
  expect(result.success && result.data.nextCursor).toBeNull();
});

test('surfaces feed errors for a retry', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'offline' } });
  expect((await fetchPosts()).success).toBe(false);
});

test('uses both cursor fields to fetch older comments', async () => {
  const comments = Array.from({ length: 30 }, (_, index) => ({ id: String(index), created_at: '2026-01-01T00:00:00Z' }));
  mockRpc.mockResolvedValue({ data: comments, error: null });
  const cursor = { created_at: '2026-02-01T00:00:00Z', id: 'cursor' };
  const result = await fetchPostComments('post', cursor);
  expect(mockRpc).toHaveBeenCalledWith('get_comments', { p_post_id: 'post', p_limit: 30, p_before_time: cursor.created_at, p_before_id: cursor.id });
  expect(result.success && result.data.nextCursor).toEqual({ created_at: comments[29].created_at, id: comments[29].id });
});

test('ends comment pagination on a short page and surfaces errors', async () => {
  mockRpc.mockResolvedValueOnce({ data: [{ id: 'one', created_at: '2026-01-01' }], error: null }).mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
  const page = await fetchPostComments('post');
  expect(page.success && page.data.nextCursor).toBeNull();
  expect((await fetchPostComments('post')).success).toBe(false);
});
