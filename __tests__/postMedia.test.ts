import { createOrUpdatePost, preparePostMedia } from '@/services/postService';
import type { ImagePickerAsset } from 'expo-image-picker';

const mockRpc = jest.fn();
const mockUpload = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
jest.mock('@/services/imageService', () => ({ uploadFileWithProgress: (...args: unknown[]) => mockUpload(...args) }));

const asset: ImagePickerAsset = { uri: 'file:///photo.jpg', width: 800, height: 600, type: 'image', mimeType: 'image/jpeg', fileSize: 2048 };
const base = { id: 'post-id', editing: false, body: '', userId: 'user-id', mediaId: 'media-id', existingMedia: [] };

beforeEach(() => { mockRpc.mockReset(); mockUpload.mockReset(); });

test('uploads selected media and publishes its metadata', async () => {
  mockUpload.mockResolvedValue({ success: true, path: 'user-id/posts/media-id.jpg', existed: false });
  mockRpc.mockResolvedValue({ data: 'post-id', error: null });
  expect(await createOrUpdatePost({ ...base, file: asset })).toEqual({ success: true, data: 'post-id' });
  expect(mockUpload).toHaveBeenCalledWith('user-id/posts/media-id.jpg', asset.uri, 'image/jpeg');
  expect(mockRpc).toHaveBeenCalledWith('create_post', expect.objectContaining({ p_id: 'post-id', p_media: [expect.objectContaining({ path: 'user-id/posts/media-id.jpg', size_bytes: 2048, width: 800, height: 600 })] }));
});

test('does not publish when upload fails', async () => {
  mockUpload.mockResolvedValue({ success: false, retryable: true });
  expect((await createOrUpdatePost({ ...base, file: asset })).success).toBe(false);
  expect(mockRpc).not.toHaveBeenCalled();
});

test('rejects videos longer than a minute before upload', async () => {
  const result = await preparePostMedia({ ...asset, type: 'video', mimeType: 'video/mp4', duration: 61000 }, 'user-id', 'media-id');
  expect(result.success).toBe(false);
  expect(mockUpload).not.toHaveBeenCalled();
});

test('retries an existing upload using the same post and media IDs', async () => {
  mockUpload.mockResolvedValue({ success: true, path: 'user-id/posts/media-id.jpg', existed: true });
  mockRpc.mockResolvedValue({ data: 'post-id', error: null });
  expect((await createOrUpdatePost({ ...base, file: asset })).success).toBe(true);
  expect(mockRpc).toHaveBeenCalledWith('create_post', expect.objectContaining({ p_id: 'post-id', p_media: [expect.objectContaining({ path: 'user-id/posts/media-id.jpg' })] }));
});
