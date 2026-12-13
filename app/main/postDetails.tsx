import { ScrollView, StyleSheet, View, Text, TouchableOpacity, Alert, TextInput, KeyboardAvoidingView, Platform } from 'react-native'
import React, { useEffect, useRef, useState } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { createComment, fetchPostDetails, removeComment, removePost } from '@/services/postService';
import { hp, wp } from '@/helpers/common';
import { theme } from '@/constants/theme';
import PostCard from '@/components/PostCard';
import { useAuth } from '@/contexts/AuthContexts';
import Loading from '@/components/Loading';
import Input from '@/components/Input';
import Icon from '@/assets/icons';
import CommentItem from '@/components/CommentItem';
import BackButton from '@/components/BackButton';
import { supabase } from '@/lib/supabase';
import { getUserData } from '@/services/userService';
import type { Comment, Like, Post } from '@/types/domain';

type PostType = Post & { postLikes?: Like[]; comments: Comment[] };

const PostDetails = () => {

  const { postId, commentId } = useLocalSearchParams();
  const { user } = useAuth();
  const router = useRouter();
  const [post, setPost] = useState<PostType | null>(null);
  const [startLoading, setStartLoading] = useState(true);
  const inputRef = useRef<TextInput>(null);
  const commentRef = useRef<string>('');
  const [loading, setLoading] = useState(false);

  const handleNewComment = async (payload: any) => {
    if (payload.new) {
      let newComment = { ...payload.new };
      let res = await getUserData(newComment.userId);
      newComment.user = res.success ? res.data : {};
      setPost(prevPost => {
        if (!prevPost) return prevPost;
        if ((prevPost.comments || []).some(c => c.id === newComment.id)) return prevPost;
        return {
          ...prevPost,
          comments: [newComment, ...(prevPost.comments || [])]
        };
      });
    }
  }

  const onDeleteComment = async (comment: { id: string; userId?: string }) => {
    let res = await removeComment(comment?.id);
    if (!res.error) {
      setPost(prevPost => {
        if (!prevPost) return prevPost;
        return {
          ...prevPost,
          comments: prevPost.comments.filter(c => c.id !== comment.id)
        };
      });
    } else {
      Alert.alert('Comment', 'Could not delete comment.')
    }
  }


  useEffect(() => {
  const getPostDetails = async () => {
    let res = await fetchPostDetails(postId as string);
    if (res.success) setPost(res.data);
    setStartLoading(false);
  }

  const handleLikeEvent = (payload: any) => {
    if (payload.eventType === 'INSERT' && payload?.new?.postId) {
      setPost(prevPost => {
        if (!prevPost || prevPost.id !== payload.new.postId) return prevPost;
        const currentLikes = prevPost.postLikes || [];
        if (currentLikes.some((l: any) => l.id === payload.new.id)) return prevPost;
        return { ...prevPost, postLikes: [...currentLikes, payload.new] };
      });
    }

    if (payload.eventType === 'DELETE' && payload?.old?.id) {
      setPost(prevPost => {
        if (!prevPost) return prevPost;
        const currentLikes = prevPost.postLikes || [];
        if (!currentLikes.some((l: any) => l.id === payload.old.id)) return prevPost;
        return { ...prevPost, postLikes: currentLikes.filter((l: any) => l.id !== payload.old.id) };
      });
    }
  }

  let commentChannel = supabase
    .channel(`comments-postdetails-${postId}-${Date.now()}`)
    .on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'comments',
      filter: `postId=eq.${postId}`
    }, handleNewComment)
    .subscribe();

  let likeChannel = supabase
    .channel(`postlikes-postdetails-${postId}-${Date.now()}`)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'postLikes',
      filter: `postId=eq.${postId}`
    }, handleLikeEvent)
    .subscribe();

  getPostDetails();

  return () => {
    supabase.removeChannel(commentChannel);
    supabase.removeChannel(likeChannel);
  }
}, [postId])

  const onNewComment = async () => {
    if (!commentRef.current || !user || !post) return null;
   let data = {
      userId: user.id,
      postId: post.id,
      text: commentRef.current
    }
    setLoading(true);
    let res = await createComment(data);
    setLoading(false);
    if (!res.error) {
      const created = res.data;
      if (created) {
        const profile = { id: user.id, name: user.name, image: user.image };
        setPost(prev => prev ? { ...prev, comments: prev.comments.some(comment => comment.id === created.id) ? prev.comments : [{ ...created, user: profile }, ...prev.comments] } : prev);
      }
      inputRef?.current?.clear();
      commentRef.current = "";
    } else {
      Alert.alert('Comment', 'Could not add comment.')
    }
  }

  const onDeletePost = async (item: any) => {
    let res = await removePost(postId as string);
    if (!res.error) {
      router.back();
    } else {
      Alert.alert('Post', 'Could not delete post.')
    }
  }

  const onEditPost = async (item: any) => {
    router.push({ pathname: '/main/newPost', params: { id: item.id } })
  }

  if (startLoading) {
    return (
      <View style={styles.center}>
        <Loading />
      </View>
    )
  }

  if (!post) {
    return (
      <View style={[styles.center, { justifyContent: 'flex-start', marginTop: 100 }]}>
        <Text style={styles.notFound}>Post not found</Text>
      </View>
    )
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <BackButton />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
        <PostCard
          item={{ ...post, comments: [{ count: post?.comments?.length }] }}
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

        <View style={{ marginVertical: 15, gap: 17 }}>
          {
            post?.comments?.map(comment =>
              <CommentItem
                  key={comment?.id?.toString()}
                  item={comment}
                  canDelete={user?.id === comment.userId || user?.id === post.userId}
                  onDelete={onDeleteComment}
                  highlight={comment?.id === commentId}
                />
            )
          }

          {
            post?.comments?.length === 0 && (
              <Text style={{ color: theme.colors.text, marginLeft: 5 }}>
                Be the first one to make  a comment
              </Text>
            )
          }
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
