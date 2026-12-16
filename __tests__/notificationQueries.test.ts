import { fetchNotifications } from '@/services/notificationsService';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));

beforeEach(() => mockRpc.mockReset());

test('fetches the next page using the timestamp and id cursor', async () => {
  const entries = Array.from({ length: 50 }, (_, index) => ({ id: String(index), created_at: '2026-01-01T00:00:00Z' }));
  mockRpc.mockResolvedValue({ data: entries, error: null });
  const cursor = { created_at: '2026-02-01T00:00:00Z', id: 'cursor' };
  const result = await fetchNotifications('user', cursor);
  expect(mockRpc).toHaveBeenCalledWith('get_notifications', { p_limit: 50, p_before_time: cursor.created_at, p_before_id: cursor.id });
  expect(result.success && result.data.nextCursor).toEqual({ created_at: entries[49].created_at, id: entries[49].id });
});

test('ends on a short page and reports fetch failures', async () => {
  mockRpc.mockResolvedValueOnce({ data: [{ id: 'one', created_at: '2026-01-01' }], error: null }).mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
  const result = await fetchNotifications('user');
  expect(result.success && result.data.nextCursor).toBeNull();
  expect((await fetchNotifications('user')).success).toBe(false);
});
