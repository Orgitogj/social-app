import { ScrollView, StyleSheet, View, Text, TouchableOpacity, Alert, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { createComment, removeComment, removePost } from '@/services/postService';
import { hp, wp } from '@/helpers/common';
import { theme } from '@/constants/theme';
import PostCard from '@/components/PostCard';
import { useAuth } from '@/contexts/AuthContexts';
import Loading from '@/components/Loading';
import Input from '@/components/Input';
import Icon from '@/assets/icons';
import CommentItem from '@/components/CommentItem';
import BackButton from '@/components/BackButton';
import { postKeys, usePostComments, usePostDetails } from '@/hooks/usePosts';
import type { Comment, Post } from '@/types/domain';
import type { Cursor, Page } from '@/helpers/pagination';

const PostDetails = () => {
  const { postId, commentId } = useLocalSearchParams<{ postId?: string; commentId?: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const client = useQueryClient();
  const detail = usePostDetails(user?.id, postId);
  const commentsQuery = usePostComments(user?.id, postId);
  const comments = commentsQuery.comments;
  const post = detail.data;
  const inputRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);
  const listOffset = useRef<number | null>(null);
  const targetOffset = useRef<number | null>(null);
  const searchedPages = useRef(0);
  const commentRef = useRef('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    searchedPages.current = 0;
    targetOffset.current = null;
  }, [commentId, postId]);

  useEffect(() => {
    if (!commentId || !commentsQuery.isSuccess || comments.some(comment => comment.id === commentId) || !commentsQuery.hasNextPage || commentsQuery.isFetching || commentsQuery.isFetchNextPageError || searchedPages.current >= 10) return;
    searchedPages.current += 1;
    void commentsQuery.fetchNextPage();
  }, [commentId, comments, commentsQuery.isSuccess, commentsQuery.hasNextPage, commentsQuery.isFetching, commentsQuery.isFetchNextPageError, commentsQuery.fetchNextPage]);

  const scrollToComment = () => {
    if (listOffset.current === null || targetOffset.current === null) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, listOffset.current + targetOffset.current - 20), animated: true });
  };

  const refresh = () => client.invalidateQueries({ queryKey: postKeys.all });
  const onDeleteComment = async (comment: { id: string }) => {
    const result = await removeComment(comment.id);
    if (result.error) return Alert.alert('Comment', 'Could not delete comment.');
    if (postId && user?.id) client.setQueryData<InfiniteData<Page<Comment>, Cursor | null>>(postKeys.comments(user.id, postId), previous => previous ? { ...previous, pages: previous.pages.map(page => ({ ...page, items: page.items.filter(item => item.id !== comment.id) })) } : previous);
    void refresh();
  };

  const onNewComment = async () => {
    if (!commentRef.current.trim() || !user || !post || loading) return;
    setLoading(true);
    try {
      const result = await createComment({ userId: user.id, postId: post.id, text: commentRef.current });
      if (result.error) return Alert.alert('Comment', 'Could not add comment.');
      const created = result.data;
      if (created) client.setQueryData<InfiniteData<Page<Comment>, Cursor | null>>(postKeys.comments(user.id, post.id), previous => previous ? { ...previous, pages: previous.pages.map((page, index) => index === 0 ? { ...page, items: page.items.some(comment => comment.id === created.id) ? page.items : [{ ...created, user: { id: user.id, name: user.name, image: user.image } }, ...page.items] } : page) } : previous);
      inputRef.current?.clear();
      commentRef.current = '';
      void refresh();
    } catch {
      Alert.alert('Comment', 'Could not add comment.');
    } finally {
      setLoading(false);
    }
  };

  const onDeletePost = async () => {
    if (!postId) return;
    const result = await removePost(postId);
    if (result.error) return Alert.alert('Post', 'Could not delete post.');
    void refresh();
    router.back();
  };

  const onEditPost = (item: Post) => router.push({ pathname: '/main/newPost', params: { id: item.id } });

  if (detail.isLoading) return <View style={styles.center}><Loading /></View>;
  if (!post) return <View style={[styles.center, { justifyContent: 'flex-start', marginTop: 100 }]}><Text style={styles.notFound} onPress={() => { void detail.refetch(); }}>Post unavailable. Tap to retry.</Text></View>;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <BackButton />
      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
        <PostCard
          item={post}
          currentUser={user}
          router={router}
          hasShadow={false}
          showMoreIcon={false}
          showDelete={true}
          onDelete={onDeletePost}
          onEdit={onEditPost}
        />

        <View style={styles.inputContainer}>
          <Input
            inputRef={inputRef}
            placeholder="Type comment"
            onChangeText={value => commentRef.current = value}
            placeholderTextColor={theme.colors.textLight}
            containerStyle={{ flex: 1, height: hp(6.2), borderRadius: theme.radius.xl }} />

          {
            loading ? (
              <View style={styles.loading}>
                <Loading size="small" />
              </View>
            ) : (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Send comment" style={styles.sendIcon} onPress={onNewComment}>
                <Icon name="send" color={theme.colors.primaryDark} />
              </TouchableOpacity>
            )
          }
        </View>

        <View style={{ marginVertical: 15, gap: 17 }} onLayout={event => { listOffset.current = event.nativeEvent.layout.y; scrollToComment(); }}>
          {
            comments.map(comment =>
              <View key={comment.id} onLayout={comment.id === commentId ? event => { targetOffset.current = event.nativeEvent.layout.y; scrollToComment(); } : undefined}>
              <CommentItem
                  key={comment?.id?.toString()}
                  item={comment}
                  canDelete={user?.id === comment.userId || user?.id === post.userId}
                  onDelete={onDeleteComment}
                  highlight={comment?.id === commentId}
                />
              </View>
            )
          }

          {
            !commentsQuery.isLoading && !commentsQuery.isError && comments.length === 0 && (
              <Text style={{ color: theme.colors.text, marginLeft: 5 }}>
                Be the first one to make  a comment
              </Text>
            )
          }
          {commentsQuery.isLoading && <Loading size="small" />}
          {commentsQuery.isError && !commentsQuery.isFetchNextPageError && <Text accessibilityRole="button" onPress={() => { void commentsQuery.refetch(); }}>Could not load comments. Tap to retry.</Text>}
          {commentsQuery.isFetchNextPageError && <Text>Could not load more comments.</Text>}
          {commentId && commentsQuery.isSuccess && !commentsQuery.isFetching && !commentsQuery.hasNextPage && !comments.some(comment => comment.id === commentId) && <Text>That comment is no longer available.</Text>}
          {commentsQuery.hasNextPage && (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Load more comments" disabled={commentsQuery.isFetchingNextPage} onPress={() => { void commentsQuery.fetchNextPage(); }}>
              <Text>{commentsQuery.isFetchingNextPage ? 'Loading comments...' : commentsQuery.isFetchNextPageError ? 'Retry loading comments' : commentId && !comments.some(comment => comment.id === commentId) && searchedPages.current >= 10 ? 'Continue searching comments' : 'Load more comments'}</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

export default PostDetails

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'white',
    paddingVertical: wp(7),
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  list: {
    paddingHorizontal: wp(4),
  },
  sendIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.8,
    borderColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    borderCurve: 'continuous',
    height: hp(5.8),
    width: hp(5.8)
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  notFound: {
    fontSize: hp(2.5),
    color: theme.colors.text,
    fontWeight: theme.fonts.medium as any,
  },
  loading: {
    height: hp(5.8),
    width: hp(5.8),
    justifyContent: 'center',
    alignItems: 'center',
    transform: [{ scale: 1.3 }]
  }
})
