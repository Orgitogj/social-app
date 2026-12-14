import { useEffect, useId, useMemo } from 'react';
import { useInfiniteQuery, useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { deduplicate, type Cursor } from '@/helpers/pagination';
import { createPostLike, fetchPostComments, fetchPostDetails, fetchPosts, removePostLike } from '@/services/postService';
import { getUserData } from '@/services/userService';
import type { Post } from '@/types/domain';

export const postKeys = {
  all: ['posts'] as const,
  feeds: ['posts', 'feed'] as const,
  feed: (viewerId: string, authorId?: string) => ['posts', 'feed', viewerId, authorId ?? 'all'] as const,
  detail: (viewerId: string, postId: string) => ['posts', 'detail', viewerId, postId] as const,
  comments: (viewerId: string, postId: string) => ['posts', 'comments', viewerId, postId] as const,
};

export function usePostFeed(viewerId?: string, authorId?: string) {
  const client = useQueryClient();
  const instanceId = useId();
  const query = useInfiniteQuery({
    queryKey: postKeys.feed(viewerId ?? 'missing', authorId),
    enabled: Boolean(viewerId),
    initialPageParam: null as Cursor | null,
    queryFn: async ({ pageParam }) => {
      const result = await fetchPosts(20, authorId, pageParam);
      if (!result.success) throw new Error(result.error.message);
      return result.data;
    },
    getNextPageParam: page => page.nextCursor,
  });
  useEffect(() => {
    if (!viewerId) return;
    const channel = supabase.channel(`post-feed:${viewerId}:${instanceId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, () => { void client.invalidateQueries({ queryKey: postKeys.feed(viewerId, authorId), exact: true }); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'postLikes' }, () => { void client.invalidateQueries({ queryKey: postKeys.feed(viewerId, authorId), exact: true }); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, () => { void client.invalidateQueries({ queryKey: postKeys.feed(viewerId, authorId), exact: true }); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [authorId, client, instanceId, viewerId]);
  const posts = useMemo(() => deduplicate(query.data?.pages.flatMap(page => page.items) ?? []), [query.data]);
  return { ...query, posts };
}

export function usePostLike(post: Post, userId?: string) {
  const client = useQueryClient();
  const key = ['post-like', post.id] as const;
  const pending = useMutationState({ filters: { mutationKey: key, exact: true, status: 'pending' }, select: mutation => mutation.state.variables as boolean });
  const mutation = useMutation({
    mutationKey: key,
    mutationFn: async (liked: boolean) => {
      if (!userId) throw new Error('Sign in to like posts');
      const result = liked ? await createPostLike({ postId: post.id, userId }) : await removePostLike(post.id, userId);
      if (result.error) throw new Error('Could not update like');
    },
    onSettled: async () => { await client.invalidateQueries({ queryKey: postKeys.all }); },
  });
  const liked = pending.at(-1) ?? Boolean(post.liked);
  const count = Math.max(0, (post.like_count ?? 0) + (liked === Boolean(post.liked) ? 0 : liked ? 1 : -1));
  return { liked, count, pending: pending.length > 0, setLiked: mutation.mutateAsync };
}

export function usePostDetails(viewerId?: string, postId?: string) {
  const client = useQueryClient();
  const instanceId = useId();
  const key = postKeys.detail(viewerId ?? 'missing', postId ?? 'missing');
  const query = useQuery({
    queryKey: key,
    enabled: Boolean(viewerId && postId),
    queryFn: async () => {
      if (!postId) throw new Error('Post unavailable');
      const post = await fetchPostDetails(postId);
      if (!post.success) throw new Error(post.error.message);
      return post.data;
    },
  });
  useEffect(() => {
    if (!viewerId || !postId) return;
    const refresh = () => { void client.invalidateQueries({ queryKey: postKeys.detail(viewerId, postId), exact: true }); };
    const channel = supabase.channel(`post-detail:${viewerId}:${postId}:${instanceId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts', filter: `id=eq.${postId}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'postLikes', filter: `postId=eq.${postId}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments', filter: `postId=eq.${postId}` }, () => { refresh(); void client.invalidateQueries({ queryKey: postKeys.comments(viewerId, postId), exact: true }); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [client, instanceId, postId, viewerId]);
  return query;
}

export function usePostComments(viewerId?: string, postId?: string) {
  const query = useInfiniteQuery({
    queryKey: postKeys.comments(viewerId ?? 'missing', postId ?? 'missing'),
    enabled: Boolean(viewerId && postId),
    initialPageParam: null as Cursor | null,
    queryFn: async ({ pageParam }) => {
      if (!postId) throw new Error('Post unavailable');
      const result = await fetchPostComments(postId, pageParam);
      if (!result.success) throw new Error(result.error.message);
      return result.data;
    },
    getNextPageParam: page => page.nextCursor,
  });
  const comments = useMemo(() => deduplicate(query.data?.pages.flatMap(page => page.items) ?? []), [query.data]);
  return { ...query, comments };
}

export function useProfileData(userId?: string) {
  return useQuery({
    queryKey: ['profile', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      if (!userId) throw new Error('Profile unavailable');
      const result = await getUserData(userId);
      if (!result.success) throw new Error(result.error.message);
      return result.data;
    },
  });
}
