import { View, Text, StyleSheet, ScrollView } from 'react-native'
import React, { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router'
import { fetchNotifications, markAllNotificationsRead } from '@/services/notificationsService';
import { useAuth } from '@/contexts/AuthContexts';
import { hp, wp } from '@/helpers/common';
import { theme } from '@/constants/theme';
import Notification from '@/components/Notification';
import Header from '@/components/Header';
import ScreenWrapper from '@/components/screenWrapper';

const Notifications = () => {

  const router = useRouter();
  const { user } = useAuth();
  const client = useQueryClient();
  const notifications = useQuery({
    queryKey: ['notifications', 'list', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      if (!user?.id) throw new Error('Sign in to see notifications');
      const result = await fetchNotifications(user.id);
      if (!result.success) throw new Error(result.error.message);
      return result.data;
    },
  });

  useEffect(() => {
    if (!user?.id) return;
    void markAllNotificationsRead().then(() => client.invalidateQueries({ queryKey: ['notifications', 'unreadCount'] }));
  }, [client, user?.id]);

  return (
    <ScreenWrapper>
      <View style={styles.container}>
        <Header title="Notifications" />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listStyle}>

          {
            (notifications.data ?? []).map(item => {
              return (
                <Notification
                  item={item}
                  key={item?.id}
                  router={router}
                />
              )
            })
          }

          {
            notifications.isSuccess && notifications.data.length === 0 && (
              <Text style={styles.noData}>No notifications yet</Text>
            )
          }
          {notifications.isError ? <Text style={styles.noData} onPress={() => { void notifications.refetch(); }}>Could not load notifications. Tap to retry.</Text> : null}
        </ScrollView>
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
