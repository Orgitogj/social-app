import { Stack, useRouter, useSegments } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { AuthProvider, useAuth } from '@/contexts/AuthContexts';
import { supabase } from '@/lib/supabase';
import { queryClient } from '@/lib/queryClient';
import type { User } from '@supabase/supabase-js';
import { getUserData } from '@/services/userService';
import { fetchNotificationPreferences, unreadNotificationCount } from '@/services/notificationsService';
import { usePushRegistration } from '@/hooks/usePushRegistration';
import { useIncomingNavigation } from '@/hooks/useIncomingNavigation';
import { useUnreadMessageCount } from '@/hooks/useChat';
import { theme } from '@/constants/theme';

export default function RootLayout() {
  return <QueryClientProvider client={queryClient}><AuthProvider><MainLayout /></AuthProvider></QueryClientProvider>;
}

function MainLayout() {
  const { authUser, setAuth, setUserData } = useAuth();
  const [ready, setReady] = useState(false);
  const requestId = useRef(0);
  const identity = useRef<string | null | undefined>(undefined);
  const router = useRouter();
  const segments = useSegments();
  const client = useQueryClient();
  const preferences = useQuery({
    queryKey: ['notifications', 'preferences'],
    enabled: Boolean(authUser),
    queryFn: async () => {
      const result = await fetchNotificationPreferences();
      if (!result.success) throw new Error(result.error.message);
      return result.data;
    },
  });
  const unreadMessages = useUnreadMessageCount(authUser?.id);
  const unreadNotifications = useQuery({
    queryKey: ['notifications', 'unreadCount'],
    enabled: Boolean(authUser),
    queryFn: async () => {
      const result = await unreadNotificationCount();
      if (!result.success) throw new Error(result.error.message);
      return result.data;
    },
  });
  usePushRegistration(Boolean(authUser && preferences.data?.push_enabled));

  useEffect(() => {
    let active = true;
    let receivedAuthEvent = false;
    const update = async (session: User | null) => {
      if (!active) return;
      const currentRequest = ++requestId.current;
      const nextIdentity = session?.id ?? null;
      if (identity.current !== nextIdentity) {
        identity.current = nextIdentity;
        setReady(false);
        setUserData(null);
        client.clear();
      }
      setAuth(session);
      if (session) {
        try {
          const result = await getUserData(session.id);
          if (active && currentRequest === requestId.current && result.success) setUserData(result.data);
        } catch {
          if (!active || currentRequest !== requestId.current) return;
        }
      }
      if (active && currentRequest === requestId.current) setReady(true);
    };
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'INITIAL_SESSION' || event === 'PASSWORD_RECOVERY' || event === 'USER_UPDATED') {
        receivedAuthEvent = true;
        void update(session?.user ?? null);
      }
    });
    void supabase.auth.getSession().then(({ data }) => { if (!receivedAuthEvent) void update(data.session?.user ?? null); }).catch(() => { if (!receivedAuthEvent) void update(null); });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [client, setAuth, setUserData]);

  useEffect(() => {
    if (!ready) return;
    const inApp = segments[0] === 'main';
    if (inApp && !authUser) router.replace('/welcome');
    if (!authUser && (!segments.length || (segments[0] as string | undefined) === 'index')) router.replace('/welcome');
    if (!inApp && authUser) router.replace('/main/home');
  }, [authUser, ready, router, segments]);

  useIncomingNavigation(ready, Boolean(authUser));

  useEffect(() => {
    if (!authUser) return;
    const channel = supabase
      .channel(`notification-badge:${authUser.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `receiverId=eq.${authUser.id}` }, () => {
        void client.invalidateQueries({ queryKey: ['notifications', 'unreadCount'], exact: true });
        void client.invalidateQueries({ queryKey: ['notifications', 'list', authUser.id], exact: true });
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [authUser, client]);

  useEffect(() => {
    if (!authUser) return;
    const count = (unreadMessages.data ?? 0) + (unreadNotifications.data ?? 0);
    void Notifications.setBadgeCountAsync(count).catch(() => undefined);
  }, [authUser, unreadMessages.data, unreadNotifications.data]);

  if (!ready) return null;
  return <Stack screenOptions={{ headerShown: false }}>
    <Stack.Screen name="main/postDetails" options={{ presentation: 'modal' }} />
    <Stack.Screen name="main/chat" options={{ presentation: 'card' }} />
    <Stack.Screen name="main/storyComposer" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
    <Stack.Screen name="main/storyViewer" options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: theme.colors.media } }} />
  </Stack>;
}
