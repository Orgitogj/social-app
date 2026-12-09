import { StyleSheet, StyleProp, ImageStyle } from 'react-native';
import React from 'react';
import { theme } from '@/constants/theme';
import { hp } from '@/helpers/common';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContexts';
import { supabase } from '@/lib/supabase';
import { STORAGE_BUCKET } from '@/constants';
type AvatarProps = {
  uri?: string | null;
  size?: number;
  rounded?: number;
  style?: StyleProp<ImageStyle>;
};

const Avatar = ({
  uri,
  size = hp(4.5),
  rounded = theme.radius.md,
  style = {},
}: AvatarProps) => {
  const { authUser } = useAuth();
  const directUri = uri && /^(https?:|file:|content:|blob:|data:)/i.test(uri) ? uri : null;
  const image = useQuery({
    queryKey: ['avatar', authUser?.id, uri],
    enabled: Boolean(authUser?.id && uri && !directUri),
    staleTime: 240_000,
    gcTime: authUser?.id && uri && !directUri ? 300_000 : 0,
    refetchInterval: 240_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrl(uri!, 300);
      if (error || !data?.signedUrl) throw new Error('Profile image unavailable');
      return data.signedUrl;
    },
  });
  const imageUri = directUri ?? image.data;
  return (
    <Image
      source={imageUri ? { uri: imageUri } : require('../assets/images/defaultUser.png')}
      transition={100}
      style={[
        styles.avatar,
        {
          height: size,
          width: size,
          borderRadius: rounded,
        },
        style,
      ]}
    />
  );
};

export default Avatar;

const styles = StyleSheet.create({
  avatar: {
    borderCurve: 'continuous',
    borderColor: theme.colors.darkLight,
    borderWidth: 1,
  },
});
