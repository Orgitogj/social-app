import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native'
import React, { useEffect, useMemo } from 'react'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router'
import { fetchNotifications, markAllNotificationsRead } from '@/services/notificationsService';
import { useAuth } from '@/contexts/AuthContexts';
import { hp, wp } from '@/helpers/common';
import { theme } from '@/constants/theme';
import Notification from '@/components/Notification';
import Header from '@/components/Header';
import ScreenWrapper from '@/components/screenWrapper';
import Loading from '@/components/Loading';
import { deduplicate, type Cursor } from '@/helpers/pagination';

const Notifications = () => {

  const router = useRouter();
  const { user } = useAuth();
  const client = useQueryClient();
  const notifications = useInfiniteQuery({
    queryKey: ['notifications', 'list', user?.id],
    enabled: Boolean(user?.id),
    initialPageParam: null as Cursor | null,
    queryFn: async ({ pageParam }) => {
      if (!user?.id) throw new Error('Sign in to see notifications');
      const result = await fetchNotifications(user.id, pageParam);
      if (!result.success) throw new Error(result.error.message);
      return result.data;
    },
    getNextPageParam: page => page.nextCursor,
  });
  const items = useMemo(() => deduplicate(notifications.data?.pages.flatMap(page => page.items) ?? []), [notifications.data]);

  useEffect(() => {
    if (!user?.id) return;
    void markAllNotificationsRead().then(() => client.invalidateQueries({ queryKey: ['notifications', 'unreadCount'] }));
  }, [client, user?.id]);

  return (
    <ScreenWrapper>
      <View style={styles.container}>
        <Header title="Notifications" />
        <FlatList
          accessibilityLabel="Notifications"
          data={items}
          keyExtractor={item => item.id}
          renderItem={({ item }) => <Notification item={item} router={router} />}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listStyle}
          onEndReached={() => { if (notifications.hasNextPage && !notifications.isFetching && !notifications.isFetchNextPageError) void notifications.fetchNextPage(); }}
          onEndReachedThreshold={0.25}
          ListEmptyComponent={notifications.isLoading ? <Loading /> : notifications.isError && !notifications.data ? <Pressable accessibilityRole="button" onPress={() => { void notifications.refetch(); }}><Text style={styles.noData}>Could not load notifications. Tap to retry.</Text></Pressable> : <Text style={styles.noData}>No notifications yet</Text>}
          ListFooterComponent={notifications.isFetchingNextPage ? <Loading size="small" /> : notifications.isFetchNextPageError ? <Pressable accessibilityRole="button" onPress={() => { void notifications.fetchNextPage(); }}><Text style={styles.noData}>Could not load older notifications. Tap to retry.</Text></Pressable> : null}
        />
      </View>
    </ScreenWrapper>
  )
}

export default Notifications

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  listStyle: {
    paddingVertical: 20,
    gap: 10,
  },
  noData: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.medium as any,
    color: theme.colors.text,
    textAlign: 'center',
  },
});
