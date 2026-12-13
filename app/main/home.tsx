import { View, Text, StyleSheet, Pressable, FlatList } from 'react-native'
import React, { useEffect, useRef, useState } from 'react'
import ScreenWrapper from '../../components/screenWrapper'
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContexts';
import { theme } from '@/constants/theme';
import { hp, wp } from '@/helpers/common';
import Icon from '@/assets/icons';
import { useRouter } from 'expo-router';
import Avatar from '@/components/Avatar';
import { fetchPosts, fetchPostDetails } from '@/services/postService';
import { markAllNotificationsRead, unreadNotificationCount } from '@/services/notificationsService';
import PostCard from '../../components/PostCard'
import Loading from '@/components/Loading';
import { getUserData } from '@/services/userService';
import { useUnreadMessageCount } from '@/hooks/useChat';
import StoriesBar from '@/components/stories/StoriesBar';

const Home = () => {
  const { user, setAuth } = useAuth();
  const router = useRouter();
  const [posts, setPosts] = useState<any[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [notificationCount, setNotificationCount] = useState(0);
  const unreadMessages = useUnreadMessageCount(user?.id);

  const limitRef = useRef(0);
  const isFetchingRef = useRef(false);
  const hasMoreRef = useRef(true);
  const postsRef = useRef<any[]>([]);

  const handlePostEvent = async (payload: any) => {
    if (payload.eventType === 'INSERT' && payload?.new?.id) {
      const res = await fetchPostDetails(payload.new.id);
      if (!res.success) return;
      const newPost = res.data;
      setPosts(prevPosts => {
        const updated = [newPost, ...prevPosts.filter(post => post.id !== newPost.id)];
        postsRef.current = updated;
        return updated;
      });
    }

    if (payload.eventType === 'DELETE' && payload?.old?.id) {
      const deletedId = payload.old.id;
      setPosts(prevPosts => {
        const updated = prevPosts.filter(post => post.id !== deletedId);
        postsRef.current = updated;
        return updated;
      });
    }

    if (payload.eventType === 'UPDATE' && payload?.new?.id) {
      const result = await fetchPostDetails(payload.new.id);
      if (!result.success) return;
      const updatedPost = result.data;
      setPosts(prevPosts => {
        const updated = prevPosts.map(post => {
          if (post.id !== updatedPost.id) return post;
          return { ...post, ...updatedPost };
        });
        postsRef.current = updated;
        return updated;
      });
    }
  }

  const handleCommentEvent = (payload: any) => {
    if (payload.eventType === 'INSERT' && payload?.new?.postId) {
      const postId = payload.new.postId;
      setPosts(prevPosts => {
        const updated = prevPosts.map(post => {
          if (post.id !== postId) return post;
          const currentCount = post?.comments?.[0]?.count || 0;
          return {
            ...post,
            comments: [{ count: currentCount + 1 }]
          };
        });
        postsRef.current = updated;
        return updated;
      });
    }

    if (payload.eventType === 'DELETE' && payload?.old?.postId) {
      const postId = payload.old.postId;
      setPosts(prevPosts => {
        const updated = prevPosts.map(post => {
          if (post.id !== postId) return post;
          const currentCount = post?.comments?.[0]?.count || 0;
          return {
            ...post,
            comments: [{ count: Math.max(currentCount - 1, 0) }]
          };
        });
        postsRef.current = updated;
        return updated;
      });
    }
  }

  const handleLikeEvent = (payload: any) => {
    if (payload.eventType === 'INSERT' && payload?.new?.postId) {
      const postId = payload.new.postId;
      setPosts(prevPosts => {
        const updated = prevPosts.map(post => {
          if (post.id !== postId) return post;
          const currentLikes = post?.postLikes || [];
          if (currentLikes.some((l: any) => l.id === payload.new.id)) return post;
          return { ...post, postLikes: [...currentLikes, payload.new] };
        });
        postsRef.current = updated;
        return updated;
      });
    }

    if (payload.eventType === 'DELETE' && payload?.old?.id) {
      setPosts(prevPosts => {
        const updated = prevPosts.map(post => {
          const currentLikes = post?.postLikes || [];
          if (!currentLikes.some((l: any) => l.id === payload.old.id)) return post;
          return { ...post, postLikes: currentLikes.filter((l: any) => l.id !== payload.old.id) };
        });
        postsRef.current = updated;
        return updated;
      });
    }
  }

  const handleNewNotification = (payload: any) => {
    if (payload.eventType === 'INSERT' && payload?.new?.id) {
      setNotificationCount(prev => prev + 1);
    }
  }

  const PAGE_SIZE = 4;

const getPosts = async () => {
  if (!hasMoreRef.current || isFetchingRef.current) return;

  isFetchingRef.current = true;
  setLoading(true);

  const offset = postsRef.current.length;
  let res = await fetchPosts(PAGE_SIZE, undefined, offset);
  if (res.success && res.data) {
      if (res.data.length < PAGE_SIZE) {
        hasMoreRef.current = false;
        setHasMore(false);
      }
      const updated = [...postsRef.current, ...res.data];
      postsRef.current = updated;
      setPosts(updated);
  }
  setLoading(false);
  isFetchingRef.current = false;
  if (!res.success) setHasMore(hasMoreRef.current);
}

  const getNotificationCount = async () => {
    if (!user?.id) return;
    const res = await unreadNotificationCount();
    if (res.success) setNotificationCount(res.data || 0);
  }

  useEffect(() => {
    if (!user?.id) return;

    let postChannel = supabase
      .channel(`posts-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, handlePostEvent)
      .subscribe();

    let commentChannel = supabase
      .channel(`comments-home-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, handleCommentEvent)
      .subscribe();

    let likeChannel = supabase
      .channel(`postlikes-home-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'postLikes' }, handleLikeEvent)
      .subscribe();

    let notificationChannel = supabase
      .channel(`notifications-home-${Date.now()}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `receiverId=eq.${user.id}`
      }, handleNewNotification)
      .subscribe();

    getNotificationCount();
    getPosts();

    return () => {
      supabase.removeChannel(postChannel);
      supabase.removeChannel(commentChannel);
      supabase.removeChannel(likeChannel);
      supabase.removeChannel(notificationChannel);
    }
  }, [user?.id])

  const onNotificationsPress = () => {
    setNotificationCount(0);
    void markAllNotificationsRead();
    router.push('/main/notifications');
  }

  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>LinkUp</Text>
          <View style={styles.icons}>
            <Pressable onPress={() => router.push('/main/search')}>
              <Icon name="search" size={hp(3.2)} strokeWidth={2} color={theme.colors.text} />
            </Pressable>

            <Pressable onPress={() => router.push('/main/messages')}>
              <Icon name="mail" size={hp(3.2)} strokeWidth={2} color={theme.colors.text} />
              {(unreadMessages.data ?? 0) > 0 && (
                <View style={styles.pill}>
                  <Text style={styles.pillText}>{(unreadMessages.data ?? 0) > 99 ? '99+' : unreadMessages.data}</Text>
                </View>
              )}
            </Pressable>

            <Pressable onPress={onNotificationsPress}>
              <Icon name="heart" size={hp(3.2)} strokeWidth={2} color={theme.colors.text} />
              {
                notificationCount > 0 && (
                  <View style={styles.pill}>
                    <Text style={styles.pillText}>{notificationCount}</Text>
                  </View>
                )
              }
            </Pressable>
            <Pressable onPress={() => router.push('/main/newPost')}>
              <Icon name="plus" size={hp(3.2)} strokeWidth={2} color={theme.colors.text} />
            </Pressable>
            <Pressable onPress={() => router.push('/main/profile')}>
              <Avatar
                uri={user?.image}
                size={hp(5)}
                rounded={theme.radius.sm}
                style={{ borderWidth: 2 }}
              />
            </Pressable>
          </View>
        </View>

        <FlatList
          data={posts}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listStyle}
          ListHeaderComponent={<StoriesBar />}
          ListHeaderComponentStyle={styles.stories}
          keyExtractor={item => item.id.toString()}
          renderItem={({ item }) => (
            <PostCard
              item={item}
              currentUser={user}
              router={router}
            />
          )}
          onEndReached={() => {
            getPosts();
          }}
          onEndReachedThreshold={0.1}
          ListFooterComponent={
            hasMore ? (
              <View style={{ marginVertical: posts.length === 0 ? 200 : 30 }}>
                <Loading />
              </View>
            ) : (
              <View style={{ marginVertical: 30 }}>
                <Text style={styles.noPosts}>No more posts</Text>
              </View>
            )
          }
        />
      </View>
    </ScreenWrapper>
  )
}

export default Home

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginHorizontal: wp(4),
  },

  title: {
    color: theme.colors.text,
    fontSize: hp(3.2),
    fontWeight: theme.fonts.bold as any,
  },

  avatarImage: {
    height: hp(4.3),
    width: hp(4.3),
    borderRadius: theme.radius.sm,
    borderCurve: 'continuous',
    borderColor: theme.colors.gray,
    borderWidth: 3,
  },

  icons: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 18
  },

  stories: {
    marginHorizontal: -wp(4),
    marginBottom: 16,
  },

  listStyle: {
    paddingTop: 20,
    paddingHorizontal: wp(4),
  },

  noPosts: {
    fontSize: hp(2),
    textAlign: 'center',
    color: theme.colors.text,
  },

  pill: {
    position: 'absolute',
    right: -10,
    top: -4,
    height: hp(2.2),
    width: hp(2.2),
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: theme.colors.roseLight,
  },

  pillText: {
    color: 'white',
    fontSize: hp(1.2),
    fontWeight: theme.fonts.bold as any,
  },
});
