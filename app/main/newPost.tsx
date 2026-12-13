import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Keyboard,
  Image,
  Alert,
} from 'react-native';
import React, { useEffect, useRef, useState } from 'react'
import ScreenWrapper from '@/components/screenWrapper'
import Header from '@/components/Header'
import { theme } from '@/constants/theme'
import { hp, wp } from '@/helpers/common'
import Avatar from '@/components/Avatar'
import { useAuth } from '@/contexts/AuthContexts'
import RichTextEditor from '@/components/RichTextEditor'
import { useLocalSearchParams, useRouter } from 'expo-router'
import Icon from '@/assets/icons'
import Button from '@/components/Button'
import * as ImagePicker from 'expo-image-picker'
import { supabase } from '@/lib/supabase'
import type { PostMedia } from '@/types/domain'
import { VideoView, useVideoPlayer } from 'expo-video'
import { createOrUpdatePost, fetchPostDetails } from "../../services/postService"
import { useQueryClient } from '@tanstack/react-query';
import { postKeys } from '@/hooks/usePosts';

const NewPost = () => {

  const post = useLocalSearchParams<{ id?: string }>();
  const bodyRef = useRef("");
  const editorRef = useRef<any>(null);
  const router = useRouter();
  const client = useQueryClient();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [existingMedia, setExistingMedia] = useState<PostMedia[]>([]);
  const [existingUrl, setExistingUrl] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(Boolean(post.id));
  const [loadFailed, setLoadFailed] = useState(false);
  const [postOptions, setPostOptions] = useState<{ visibility: string; status: string }>({ visibility: 'public', status: 'published' });
  const postId = useRef(post.id ?? crypto.randomUUID());
  const mediaId = useRef(crypto.randomUUID());
  const localVideoPlayer = useVideoPlayer(file?.uri ?? existingUrl ?? '', player => { player.loop = true; });

  useEffect(() => {
    if (!post.id) return;
    let active = true;
    void (async () => {
      const result = await fetchPostDetails(post.id!);
      if (!active) return;
      if (!result.success) { setLoadFailed(true); setInitializing(false); return; }
      bodyRef.current = result.data.body;
      setExistingMedia(result.data.media ?? []);
      setPostOptions({ visibility: result.data.visibility, status: result.data.status });
      setTimeout(() => editorRef.current?.setContentHTML(result.data.body), 300);
      const path = result.data.media?.[0]?.path;
      if (path) {
        const { data } = await supabase.storage.from('uploads').createSignedUrl(path, 3600);
        if (active) setExistingUrl(data?.signedUrl ?? null);
      }
      if (active) setInitializing(false);
    })();
    return () => { active = false; };
  }, [post.id]);

  const onPick = async (isImage: boolean) => {
    let mediaConfig: any = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.7,
    }

    if (!isImage) {
      mediaConfig = {
        mediaTypes: ['videos'],
        allowsEditing: true
      }
    }

    const result = await ImagePicker.launchImageLibraryAsync(mediaConfig);
    if (!result.canceled) {
      setFile(result.assets[0]);
      mediaId.current = crypto.randomUUID();
    }
  }

  const onSubmit = async () => {

    if (initializing || loadFailed || !user?.id) return;
    if (!bodyRef.current && !file && !existingMedia.length) {
      Alert.alert('Post', "Please choose an image or add an post body")
      return
    }

    const data = {
      id: postId.current,
      editing: Boolean(post.id),
      file,
      body: bodyRef.current,
      userId: user.id,
      mediaId: mediaId.current,
      existingMedia,
      ...postOptions,
    }

    setLoading(true);
    let res: any = await createOrUpdatePost(data);
    setLoading(false);

    if (res?.success) {
      void client.invalidateQueries({ queryKey: postKeys.all });
      setFile(null);
      bodyRef.current = ''
      editorRef.current?.setContentHTML('');
      router.back();
    } else {
      Alert.alert('Post', res?.msg)
    }
  }

  return (
    <ScreenWrapper bg="white">
      <TouchableWithoutFeedback
        onPress={() => {
          Keyboard.dismiss();
          editorRef.current?.blurContentEditor?.();
        }}
      >
        <View style={styles.container}>
          <Header title={post.id ? 'Edit post' : 'Create post'} />
          {loadFailed ? <Text>Could not load this post. Go back and try again.</Text> : null}
          <ScrollView
            contentContainerStyle={{ gap: 20 }}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.header}>
              <Avatar
                uri={user?.image}
                size={hp(6.5)}
                rounded={theme.radius.xl}
              />
              <View style={{ gap: 2 }}>
                <Text style={styles.username}>
                  {user && user.name}
                </Text>
                <Text style={styles.publicText}>
                  Public
                </Text>
              </View>
            </View>

            <View style={styles.textEditor}>
              <RichTextEditor editorRef={editorRef} onChange={body => bodyRef.current = body} />
            </View>

            {
              (file || existingMedia.length > 0) && (
                <View style={styles.file}>
                  {
                    (file?.type ?? existingMedia[0]?.type) === 'video' ? (
                      <VideoView style={{ flex: 1 }} player={localVideoPlayer} nativeControls contentFit="cover" />
                    ) : (
                      <Image
                        source={{ uri: file?.uri ?? existingUrl ?? undefined }}
                        resizeMode='cover'
                        style={{ flex: 1 }}
                      />
                    )
                  }

                  <TouchableOpacity style={styles.closeIcon} onPress={() => { setFile(null); setExistingMedia([]); setExistingUrl(null); }}>
                    <Icon name="delete" size={22} color="white" />
                  </TouchableOpacity>
                </View>
              )
            }

            <View style={styles.media}>
              <Text style={styles.addImageText}>Add to your post</Text>
              <View style={styles.mediaIcons}>
                <TouchableOpacity onPress={() => onPick(true)}>
                  <Icon name="image" size={30} color={theme.colors.dark} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => onPick(false)}>
                  <Icon name="video" size={33} color={theme.colors.dark} />
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>

          <Button
            buttonStyle={{ height: hp(6.2) }}
            title={post && post.id ? "Update" : "Post"}
            loading={loading || initializing}
            hasShadow={false}
            onPress={onSubmit}
          />
        </View>
      </TouchableWithoutFeedback>
    </ScreenWrapper>
  )
}

export default NewPost

const styles = StyleSheet.create({
  container: {
    flex: 1,
    marginBottom: 30,
    paddingHorizontal: wp(4),
    gap: 15,
  },
  title: {
    fontSize: hp(2.5),
    fontWeight: theme.fonts.semibold as any,
    color: theme.colors.text,
    textAlign: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  username: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.semibold as any,
    color: theme.colors.text,
    marginLeft: 15
  },
  avatar: {
    height: hp(6.5),
    width: hp(6.5),
    borderRadius: theme.radius.xl,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.1)'
  },
  publicText: {
    fontSize: hp(1.7),
    fontWeight: theme.fonts.medium as any,
    color: theme.colors.textLight,
    marginLeft: 15
  },
  textEditor: {},
  media: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    paddingHorizontal: 18,
    borderWidth: 1.5,
    borderRadius: theme.radius.xl,
    borderCurve: 'continuous',
    borderColor: theme.colors.gray
  },
  mediaIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15
  },
  addImageText: {
    fontSize: hp(1.9),
    fontWeight: theme.fonts.semibold as any,
    color: theme.colors.text,
  },
  imageIcon: {
    borderRadius: theme.radius.md,
  },
  file: {
    height: hp(30),
    width: '100%',
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    borderCurve: 'continuous'
  },
  video: {},
  closeIcon: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(255,0,0,0.6)',
    padding: 6,
    borderRadius: 50,
  }
})
