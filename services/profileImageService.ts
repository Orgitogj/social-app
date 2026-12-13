import type { ImagePickerAsset } from 'expo-image-picker';
import { IMAGE_SIZE_LIMIT, STORY_SOURCE_MAX_PIXELS } from '@/constants';
import { normalizeStoryMimeType } from '@/helpers/stories';
import { imageMimeTypeSchema } from '@/helpers/validation';
import { deleteCachedFile, localFileSize, renderJpeg } from '@/services/storyMediaService';
import { uploadFileWithProgress } from '@/services/imageService';

export async function uploadProfileImage(userId: string, imageId: string, asset: ImagePickerAsset) {
  const mimeType = normalizeStoryMimeType(asset.mimeType, asset.fileName ?? asset.uri);
  if (!imageMimeTypeSchema.safeParse(mimeType).success || !(asset.width > 0 && asset.height > 0) || asset.width * asset.height > STORY_SOURCE_MAX_PIXELS) {
    return { success: false as const, message: 'Choose a supported photo with valid dimensions.' };
  }
  let preparedUri: string | undefined;
  try {
    const prepared = await renderJpeg(asset.uri, asset.width, asset.height, 1920, 0.82);
    preparedUri = prepared.uri;
    const size = localFileSize(prepared.uri) ?? (await (await fetch(prepared.uri)).blob()).size;
    if (!size || size > IMAGE_SIZE_LIMIT) return { success: false as const, message: 'The photo must be smaller than 10 MB.' };
    const path = `${userId}/profiles/${imageId}.jpg`;
    const result = await uploadFileWithProgress(path, prepared.uri, 'image/jpeg');
    return result.success ? { success: true as const, path } : { success: false as const, message: 'Could not upload the photo. Please try again.' };
  } catch {
    return { success: false as const, message: 'Could not prepare the photo. Please try another.' };
  } finally {
    if (preparedUri && preparedUri !== asset.uri) deleteCachedFile(preparedUri);
  }
}
