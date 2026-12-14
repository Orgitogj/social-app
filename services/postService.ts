import { supabase } from '@/lib/supabase';
import type { Comment, Post, PostMedia } from '@/types/domain';
import type { ServiceResult } from '@/types/result';
import { uploadFileWithProgress } from '@/services/imageService';
import { normalizeStoryMimeType } from '@/helpers/stories';
import { IMAGE_SIZE_LIMIT, VIDEO_SIZE_LIMIT } from '@/constants';
import type { ImagePickerAsset } from 'expo-image-picker';
import { localFileSize } from '@/services/storyMediaService';
import { pageFrom, type Cursor, type Page } from '@/helpers/pagination';

export async function fetchPosts(limit = 20, userId?: string, cursor?: Cursor | null): Promise<ServiceResult<Page<Post>>> {
  const { data, error } = await supabase.rpc('get_feed', { p_mode: 'all', p_user_id: userId, p_limit: limit, p_before_time: cursor?.created_at, p_before_id: cursor?.id });
  return error ? { success: false, error: { code: 'networkError', message: 'Could not fetch posts', retryable: true } } : { success: true, data: pageFrom((data ?? []) as Post[], limit) };
}
export async function fetchPostDetails(postId: string): Promise<ServiceResult<Post & { comments: Comment[] }>> { const { data, error } = await supabase.rpc('get_post', { p_id: postId }).single(); return error || !data ? { success: false, error: { code: 'notFound', message: 'Post unavailable', retryable: false } } : { success: true, data: { ...(data as Post), comments: [] } }; }
export async function fetchPostComments(postId: string, cursor?: Cursor | null): Promise<ServiceResult<Page<Comment>>> {
  const limit = 30;
  const { data, error } = await supabase.rpc('get_comments', { p_post_id: postId, p_limit: limit, p_before_time: cursor?.created_at, p_before_id: cursor?.id });
  return error ? { success: false, error: { code: 'networkError', message: 'Could not fetch comments', retryable: true } } : { success: true, data: pageFrom((data ?? []) as Comment[], limit) };
}
export async function createComment(comment: { postId: string; userId: string; text: string; parentId?: string | null }) { return supabase.from('comments').insert(comment).select().single(); }
export async function removeComment(commentId: string) { return supabase.from('comments').delete().eq('id', commentId); }
export async function removePost(postId: string) { return supabase.from('posts').delete().eq('id', postId); }
export async function createPostLike(postLike: { postId: string; userId: string }) { return supabase.from('postLikes').insert(postLike).select().single(); }
export async function removePostLike(postId: string, userId: string) { return supabase.from('postLikes').delete().eq('postId', postId).eq('userId', userId); }
const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };

export async function preparePostMedia(asset: ImagePickerAsset, userId: string, mediaId: string) {
  const mimeType = normalizeStoryMimeType(asset.mimeType, asset.fileName ?? asset.uri);
  const type: PostMedia['type'] = mimeType.startsWith('image/') ? 'image' : 'video';
  if (!extensions[mimeType] || !(asset.width > 0 && asset.height > 0)) return { success: false as const, msg: 'Choose a supported photo or video.' };
  const duration = type === 'video' && asset.duration ? asset.duration / 1000 : null;
  if (type === 'video' && (!duration || duration > 60)) return { success: false as const, msg: 'Choose a video up to 60 seconds long.' };
  try {
    const size = localFileSize(asset.uri) ?? asset.fileSize ?? (await (await fetch(asset.uri)).blob()).size;
    if (!size || size > (type === 'image' ? IMAGE_SIZE_LIMIT : VIDEO_SIZE_LIMIT)) return { success: false as const, msg: 'Photo or video is too large or could not be read.' };
    return { success: true as const, data: { type, path: `${userId}/posts/${mediaId}.${extensions[mimeType]}`, mime_type: mimeType, width: Math.round(asset.width), height: Math.round(asset.height), duration, size_bytes: size, thumbnail_path: null } };
  } catch {
    return { success: false as const, msg: 'Could not read this file.' };
  }
}

export async function createOrUpdatePost(post: { id: string; editing: boolean; body: string; userId: string; visibility?: string; status?: string; file?: ImagePickerAsset | null; mediaId: string; existingMedia: PostMedia[] }) {
  let media: Pick<PostMedia, 'type' | 'path' | 'mime_type' | 'width' | 'height' | 'duration' | 'size_bytes' | 'thumbnail_path'>[] = post.existingMedia;
  if (post.file) {
    const prepared = await preparePostMedia(post.file, post.userId, post.mediaId);
    if (!prepared.success) return prepared;
    const uploaded = await uploadFileWithProgress(prepared.data.path, post.file.uri, prepared.data.mime_type);
    if (!uploaded.success) return { success: false as const, msg: 'Upload failed. Check your connection and try again.' };
    media = [prepared.data];
  }
  try {
    const { data, error } = await supabase.rpc(post.editing ? 'update_post' : 'create_post', { p_id: post.id, p_body: post.body, p_visibility: post.visibility ?? 'public', p_status: post.status ?? 'published', p_media: media });
    return error ? { success: false as const, msg: 'Could not save post. Please try again.' } : { success: true as const, data };
  } catch {
    return { success: false as const, msg: 'Could not save post. Check your connection and try again.' };
  }
}
