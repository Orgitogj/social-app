import { View, Text, TouchableOpacity, StyleSheet, Alert, Pressable, FlatList } from 'react-native'
import React, { useEffect, useRef, useState } from 'react'
import ScreenWrapper from '@/components/screenWrapper'
import { useAuth } from '@/contexts/AuthContexts'
import { useRouter, useLocalSearchParams } from 'expo-router'
import Header from '@/components/Header'
import { wp, hp } from '@/helpers/common'
import { theme } from '@/constants/theme'
import Icon from '../../assets/icons'
import { supabase } from '@/lib/supabase'
import { fetchPosts, fetchPostDetails } from '@/services/postService'
import { getUserData } from '@/services/userService'
import { startConversation } from '@/services/chatService'
import { unregisterPushToken } from '@/services/pushService'
import PostCard from '@/components/PostCard'
import ProfileStoryAvatar from '@/components/stories/ProfileStoryAvatar'
import { useStoryMute } from '@/hooks/useStories'
import Loading from '@/components/Loading'

const PAGE_SIZE = 4;

const Profile = () => {
  const { user: currentUser, setAuth } = useAuth()
  const router = useRouter()
  const { userId } = useLocalSearchParams<{ userId?: string }>()

  const isOwnProfile = !userId || userId === currentUser?.id
  const profileUserId = isOwnProfile ? currentUser?.id : userId

  const [profileUser, setProfileUser] = useState<any>(null)
  const displayUser = isOwnProfile ? currentUser : profileUser
  const displayUserRef = useRef(displayUser)
  useEffect(() => { displayUserRef.current = displayUser }, [displayUser])

  const [posts, setPosts] = useState<any[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);

  const isFetchingRef = useRef(false);
  const hasMoreRef = useRef(true);
  const postsRef = useRef<any[]>([]);

  const loadProfileUser = async () => {
    if (isOwnProfile) return;
    if (!profileUserId) return;
    let res = await getUserData(profileUserId);
    if (res.success) setProfileUser(res.data);
  }

  const getPosts = async () => {
    if (!hasMoreRef.current || isFetchingRef.current || !profileUserId) return;

    isFetchingRef.current = true;
    setLoading(true);

    const offset = postsRef.current.length;
    let res = await fetchPosts(PAGE_SIZE, profileUserId, offset);

    if (res.success && res.data) {
      if (res.data.length < PAGE_SIZE) {
        hasMoreRef.current = false;
        setHasMore(false);
      }
      const updated = [...postsRef.current, ...res.data];
      postsRef.current = updated;
      setPosts(updated);
    } else {
      hasMoreRef.current = false;
      setHasMore(false);
    }

    setLoading(false);
    isFetchingRef.current = false;
  }

  useEffect(() => {
    hasMoreRef.current = true;
    postsRef.current = [];
    setPosts([]);
    setHasMore(true);

    loadProfileUser();
    getPosts();
  }, [profileUserId])

  useEffect(() => {
    if (!profileUserId) return;

    const handlePostEvent = async (payload: any) => {
      if (payload.eventType === 'INSERT' && payload?.new?.id) {
        const result = await fetchPostDetails(payload.new.id);
        if (!result.success) return;
        setPosts(prevPosts => {
          if (prevPosts.some(p => p.id === payload.new.id)) return prevPosts;
          const newPost = result.data;
          const updated = [newPost, ...prevPosts];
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
        if (updatedPost.userId !== profileUserId) return;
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

    let postChannel = supabase
      .channel(`posts-profile-${profileUserId}-${Date.now()}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'posts',
        filter: `userId=eq.${profileUserId}`
      }, handlePostEvent)
      .subscribe();

    let likeChannel = supabase
      .channel(`postlikes-profile-${profileUserId}-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'postLikes' }, handleLikeEvent)
      .subscribe();

    return () => {
      supabase.removeChannel(postChannel);
      supabase.removeChannel(likeChannel);
    }
  }, [profileUserId])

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
          getPosts();
        }}
        onEndReachedThreshold={0.1}
        ListFooterComponent={
          hasMore ? (
            <View style={{ marginVertical: posts.length === 0 ? 100 : 30 }}>
              <Loading />
            </View>
          ) : (
            <View style={{ marginVertical: 30 }}>
              <Text style={styles.noPosts}>No more posts</Text>
            </View>
          )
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
