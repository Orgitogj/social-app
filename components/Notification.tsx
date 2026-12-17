import { StyleSheet, Text, View, TouchableOpacity } from 'react-native'
import React from 'react'
import { theme } from '@/constants/theme'
import { hp, wp } from '@/helpers/common'
import Avatar from './Avatar'
import moment from 'moment'
import { destinationFromNotification, destinationHref } from '@/lib/deepLinking';
import { markNotificationRead } from '@/services/notificationsService';
import type { Notification as NotificationItem } from '@/types/domain';
import { useQueryClient } from '@tanstack/react-query';

type NotificationProps = {
  item: NotificationItem;
  router: { push: (href: ReturnType<typeof destinationHref>) => void };
};

const Notification = ({ item, router }: NotificationProps) => {
  const client = useQueryClient();

  const handleClick = () => {
    if (!item.read_at) void markNotificationRead(item.id).then(result => {
      if (!result.error) {
        void client.invalidateQueries({ queryKey: ['notifications', 'unreadCount'] });
        void client.invalidateQueries({ queryKey: ['notifications', 'list'] });
      }
    }).catch(() => undefined);
    const payload = { ...item.data, type: item.type };
    const destination = destinationFromNotification(payload);
    if (destination) router.push(destinationHref(destination));
  }

  const createdAt = moment(item?.created_at).format('MMM D');

  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${item.title}${item.read_at ? '' : ', unread'}`} style={[styles.container, !item.read_at && styles.unread]} onPress={handleClick}>
      <Avatar
        uri={item?.sender?.image}
        size={hp(5)} />

      <View style={styles.nameTitle}>
        <Text style={[styles.text, { color: theme.colors.textDark }]}>
          {item?.sender?.name}
        </Text>

        <Text style={styles.text}>
          {item?.title}
        </Text>
      </View>

      <Text style={[styles.text, { color: theme.colors.textLight }]}>
        {createdAt}
      </Text>
    </TouchableOpacity>
  )
}

export default Notification

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: 'white',
    borderWidth: 0.5,
    borderColor: theme.colors.darkLight,
    padding: 15,
    borderRadius: theme.radius.xxl,
    borderCurve: 'continuous',
  },
  nameTitle: {
    flex: 1,
    gap: 2,
  },
  unread: {
    borderColor: theme.colors.primaryDark,
    borderWidth: 1.5,
  },
  text: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.medium as any,
    color: theme.colors.text,
  },
});
