import type { ImagePickerAsset } from 'expo-image-picker';
import { uploadProfileImage } from '@/services/profileImageService';

const mockRender = jest.fn();
const mockSize = jest.fn();
const mockDelete = jest.fn();
const mockUpload = jest.fn();

jest.mock('@/services/storyMediaService', () => ({
  renderJpeg: (...args: unknown[]) => mockRender(...args),
  localFileSize: (...args: unknown[]) => mockSize(...args),
  deleteCachedFile: (...args: unknown[]) => mockDelete(...args),
}));
jest.mock('@/services/imageService', () => ({ uploadFileWithProgress: (...args: unknown[]) => mockUpload(...args) }));

const asset: ImagePickerAsset = { uri: 'file:///picked.png', width: 1200, height: 800, type: 'image', mimeType: 'image/png' };

beforeEach(() => {
  jest.clearAllMocks();
  mockRender.mockResolvedValue({ uri: 'file:///prepared.jpg', width: 1200, height: 800 });
  mockSize.mockReturnValue(1000);
});

test('prepares and uploads a JPEG under the user profile folder', async () => {
  mockUpload.mockResolvedValue({ success: true, existed: false });
  expect(await uploadProfileImage('user-id', 'image-id', asset)).toEqual({ success: true, path: 'user-id/profiles/image-id.jpg' });
  expect(mockUpload).toHaveBeenCalledWith('user-id/profiles/image-id.jpg', 'file:///prepared.jpg', 'image/jpeg');
  expect(mockDelete).toHaveBeenCalledWith('file:///prepared.jpg');
});

test('rejects unsupported media before uploading', async () => {
  expect((await uploadProfileImage('user-id', 'image-id', { ...asset, mimeType: 'video/mp4' })).success).toBe(false);
  expect(mockUpload).not.toHaveBeenCalled();
});

test('cleans up a prepared photo when upload fails', async () => {
  mockUpload.mockResolvedValue({ success: false, retryable: true });
  expect((await uploadProfileImage('user-id', 'image-id', asset)).success).toBe(false);
  expect(mockDelete).toHaveBeenCalledWith('file:///prepared.jpg');
});
