import { View, Text, StyleSheet, Pressable, FlatList } from 'react-native';
import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import ScreenWrapper from '../../components/screenWrapper';
import { useAuth } from '@/contexts/AuthContexts';
import { theme } from '@/constants/theme';
import { hp, wp } from '@/helpers/common';
import Icon from '@/assets/icons';
import { useRouter } from 'expo-router';
import Avatar from '@/components/Avatar';
import { markAllNotificationsRead, unreadNotificationCount } from '@/services/notificationsService';
import PostCard from '../../components/PostCard';
import Loading from '@/components/Loading';
import { useUnreadMessageCount } from '@/hooks/useChat';
import { usePostFeed } from '@/hooks/usePosts';
import StoriesBar from '@/components/stories/StoriesBar';

const Home = () => {
  const { user } = useAuth();
  const router = useRouter();
  const client = useQueryClient();
  const feed = usePostFeed(user?.id);
  const posts = feed.posts;
  const unreadMessages = useUnreadMessageCount(user?.id);
  const unreadNotifications = useQuery({
    queryKey: ['notifications', 'unreadCount'],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const result = await unreadNotificationCount();
      if (!result.success) throw new Error(result.error.message);
      return result.data;
    },
  });
  const notificationCount = unreadNotifications.data ?? 0;
  const onNotificationsPress = () => {
    void markAllNotificationsRead().then(() => client.invalidateQueries({ queryKey: ['notifications', 'unreadCount'] }));
    router.push('/main/notifications');
  };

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
            if (feed.hasNextPage && !feed.isFetching) void feed.fetchNextPage();
          }}
          onEndReachedThreshold={0.1}
          ListFooterComponent={
            feed.isLoading || feed.isFetchingNextPage ? (
              <View style={{ marginVertical: posts.length === 0 ? 200 : 30 }}>
                <Loading />
              </View>
            ) : feed.isError ? (
              <Pressable onPress={() => { void (feed.isFetchNextPageError ? feed.fetchNextPage() : feed.refetch()); }}><Text style={styles.noPosts}>Could not load posts. Tap to retry.</Text></Pressable>
            ) : !feed.hasNextPage ? (
              <View style={{ marginVertical: 30 }}>
                <Text style={styles.noPosts}>No more posts</Text>
              </View>
            ) : null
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
