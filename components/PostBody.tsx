import React, { memo, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import RenderHtml from '@native-html/render';
import { theme } from '@/constants/theme';
import { hp, sanitizeHtml } from '@/helpers/common';

const textStyle = { color: theme.colors.dark, fontSize: hp(1.5) };
const tagsStyles = {
  div: textStyle,
  p: textStyle,
  ol: textStyle,
  h1: { color: theme.colors.dark },
  h4: { color: theme.colors.dark },
};

function PostBody({ html }: { html: string }) {
  const { width } = useWindowDimensions();
  const source = useMemo(() => ({ html: sanitizeHtml(html) }), [html]);
  return <RenderHtml contentWidth={Math.max(0, width - 40)} source={source} tagsStyles={tagsStyles} />;
}

export default memo(PostBody);
