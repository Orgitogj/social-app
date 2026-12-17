import { collectPages } from '../supabase/functions/account/pagination';

test('collects all pages using the last unique key as a cursor', async () => {
  const first = Array.from({ length: 100 }, (_, index) => ({ id: String(index).padStart(3, '0') }));
  const fetchPage = jest.fn().mockResolvedValueOnce({ data: first, error: null }).mockResolvedValueOnce({ data: [{ id: '100' }], error: null }).mockResolvedValueOnce({ data: [], error: null });
  const result = await collectPages(fetchPage, 'id');
  expect(result).toHaveLength(101);
  expect(fetchPage).toHaveBeenNthCalledWith(1, null);
  expect(fetchPage).toHaveBeenNthCalledWith(2, '099');
  expect(fetchPage).toHaveBeenNthCalledWith(3, '100');
});

test('rejects a failed page instead of returning a partial export', async () => {
  const first = Array.from({ length: 100 }, (_, index) => ({ id: String(index) }));
  const fetchPage = jest.fn().mockResolvedValueOnce({ data: first, error: null }).mockResolvedValueOnce({ data: null, error: 'offline' });
  await expect(collectPages(fetchPage, 'id')).rejects.toThrow('Account export query failed');
});

test('rejects a full page with no usable cursor', async () => {
  const fetchPage = jest.fn().mockResolvedValue({ data: Array.from({ length: 100 }, () => ({})), error: null });
  await expect(collectPages(fetchPage, 'id')).rejects.toThrow('Account export cursor invalid');
});
