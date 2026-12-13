import { View, Text, TouchableOpacity, StyleSheet, Alert, Pressable, FlatList } from 'react-native';
import React from 'react';
import ScreenWrapper from '@/components/screenWrapper';
import { useAuth } from '@/contexts/AuthContexts';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Header from '@/components/Header';
import { wp, hp } from '@/helpers/common';
import { theme } from '@/constants/theme';
import Icon from '../../assets/icons';
import { supabase } from '@/lib/supabase';
import { startConversation } from '@/services/chatService';
import { unregisterPushToken } from '@/services/pushService';
import PostCard from '@/components/PostCard';
import ProfileStoryAvatar from '@/components/stories/ProfileStoryAvatar';
import { useStoryMute } from '@/hooks/useStories';
import { usePostFeed, useProfileData } from '@/hooks/usePosts';
import Loading from '@/components/Loading';

const Profile = () => {
  const { user: currentUser } = useAuth();
  const router = useRouter();
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const isOwnProfile = !userId || userId === currentUser?.id;
  const profileUserId = isOwnProfile ? currentUser?.id : userId;
  const profile = useProfileData(isOwnProfile ? undefined : profileUserId);
  const displayUser = isOwnProfile ? currentUser : profile.data;
  const feed = usePostFeed(profileUserId ? currentUser?.id : undefined, profileUserId);
  const posts = feed.posts;

  const onLogout = async () => {
    await unregisterPushToken()
    const { error } = await supabase.auth.signOut()

    if (error) {
      Alert.alert('Signout', 'Error signing out')
    }
  }

  const handleLogout = async () => {
    Alert.alert('Confirm', 'Are you sure you want to logout?', [
      {
        text: 'Cancel',
        style: 'cancel',
      },
      {
        text: 'Logout',
        onPress: () => onLogout(),
        style: 'destructive',
      },
    ])
  }

  return (
    <ScreenWrapper bg="white">
      <FlatList
        data={posts}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listStyle}
        keyExtractor={item => item.id.toString()}
        ListHeaderComponent={
          <UserHeader
            user={displayUser}
            router={router}
            handleLogout={handleLogout}
            isOwnProfile={isOwnProfile}
          />
        }
        ListHeaderComponentStyle={{ marginBottom: 30 }}
        renderItem={({ item }) => (
          <PostCard
            item={
              isOwnProfile
                ? { ...item, user: { ...item.user, name: currentUser?.name, image: currentUser?.image } }
                : item
            }
            currentUser={currentUser}
            router={router}
          />
        )}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetching) void feed.fetchNextPage();
        }}
        onEndReachedThreshold={0.1}
        ListFooterComponent={
          feed.isLoading || feed.isFetchingNextPage ? (
            <View style={{ marginVertical: posts.length === 0 ? 100 : 30 }}>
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
    </ScreenWrapper>
  )
}

type UserHeaderProps = {
  user: any;
  router: any;
  handleLogout: () => void;
  isOwnProfile: boolean;
};
const StoryMuteButton = ({ userId }: { userId: string }) => {
  const mute = useStoryMute(userId, true);
  const label = mute.muted ? 'Unmute stories' : 'Mute stories';
  const toggle = async () => {
    const saved = await mute.setMuted(!mute.muted);
    if (!saved) Alert.alert('Stories', 'This setting could not be saved. Try again.');
  };
  return (
    <TouchableOpacity style={styles.settingsButton} onPress={() => { void toggle(); }} disabled={mute.isLoading} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ checked: mute.muted, disabled: mute.isLoading }}>
      <Text style={styles.settingsButtonText}>{label}</Text>
    </TouchableOpacity>
  );
};

const UserHeader = ({ user, router, handleLogout, isOwnProfile }: UserHeaderProps) => {
  const startChat = async () => {
    if (!user?.id) return;
    const result = await startConversation(user.id);
    if (result.success) router.push({ pathname: '/main/chat', params: { conversationId: result.data } });
    else Alert.alert('Messages', 'This conversation is unavailable.');
  };
  return (
    <View style={{ flex: 1, backgroundColor: 'white', paddingHorizontal: wp(4) }}>
      <View>
        <Header title={isOwnProfile ? 'Profile' : user?.name} mb={30} />

        {isOwnProfile && (
          <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleLogout}
          >
            <Icon
              name="logout"
              color={theme.colors.rose}
            />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.container}>
        <View style={{ gap: 20 }}>
          <View style={styles.avatarContainer}>
            <ProfileStoryAvatar
              userId={user?.id}
              name={user?.name}
              image={user?.image}
              size={hp(12)}
              rounded={theme.radius.xxl * 1.4}
              own={isOwnProfile}
            />

            {isOwnProfile && (
              <Pressable
                style={styles.editIcon}
                onPress={() => router.push('/main/editProfile')}
              >
                <Icon
                  name="edit"
                  strokeWidth={2.5}
                  size={20}
                />
              </Pressable>
            )}
          </View>

            <View style={styles.userInfo}>
             <Text style={styles.userName}>{user?.name}</Text>
             <Text style={styles.infoText}>{user?.location || 'Location not set'}</Text>
           </View>

           {!isOwnProfile && <TouchableOpacity style={styles.messageButton} onPress={() => { void startChat(); }}><Text style={styles.messageButtonText}>Message</Text></TouchableOpacity>}
           {!isOwnProfile && user?.id ? <StoryMuteButton userId={user.id} /> : null}
           {isOwnProfile && <TouchableOpacity style={styles.settingsButton} onPress={() => router.push('/main/notificationSettings')}><Text style={styles.settingsButtonText}>Notification settings</Text></TouchableOpacity>}

          <View style={styles.info}>
            <Icon
              name="mail"
              size={20}
              color={theme.colors.textLight}
            />
            <Text style={styles.infoText}>{user?.email}</Text>
          </View>
          {
            user && user.phoneNumber && (
              <View style={styles.info}>
                <Icon
                  name="call"
                  size={20}
                  color={theme.colors.textLight}
                />
                <Text style={styles.infoText}>{user?.phoneNumber}</Text>
              </View>
            )
          }
          {
            user && user.bio && (
              <Text style={styles.infoText}>{user.bio}</Text>
            )
          }
        </View>
      </View>
    </View>
  )
}

export default Profile

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  headerContainer: {
    marginHorizontal: wp(4),
    marginBottom: 20,
  },

  headerShape: {
    width: wp(100),
    height: hp(20),
  },

  avatarContainer: {
    height: hp(12),
    width: hp(12),
    alignSelf: 'center',
  },

  editIcon: {
    position: 'absolute',
    bottom: 0,
    right: -12,
    padding: 7,
    borderRadius: 50,
    backgroundColor: 'white',
    shadowColor: theme.colors.textLight,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 5,
    elevation: 7,
  },

  userInfo: {
    alignItems: 'center',
    gap: 4,
  },

  userName: {
    fontSize: hp(3),
    fontWeight: '500',
    color: theme.colors.textDark,
  },

  messageButton: {
    alignSelf: 'center',
    backgroundColor: theme.colors.primaryDark,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: theme.radius.lg,
  },
  messageButtonText: {
    color: 'white',
    fontWeight: theme.fonts.semibold as any,
  },
  settingsButton: {
    alignSelf: 'center',
    borderColor: theme.colors.gray,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.lg,
  },
  settingsButtonText: {
    color: theme.colors.text,
    fontWeight: theme.fonts.medium as any,
  },

  info: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    alignSelf: 'flex-start',
  },

  infoText: {
    fontSize: hp(1.6),
    fontWeight: '500',
    color: theme.colors.textLight,
  },

  logoutButton: {
    position: 'absolute',
    right: 0,
    padding: 5,
    borderRadius: theme.radius.sm,
    backgroundColor: '#fee2e2',
  },

  listStyle: {
    paddingHorizontal: wp(4),
    paddingBottom: 30,
  },

  noPosts: {
    fontSize: hp(2),
    textAlign: 'center',
    color: theme.colors.text,
  },
})
