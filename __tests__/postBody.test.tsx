import React from 'react';
import { render, screen } from '@testing-library/react-native';
import PostBody from '@/components/PostBody';

test('renders existing rich text with headings, formatting and lists', () => {
  render(<PostBody html={'<h1>Title</h1><p>Hello <strong>world</strong> &amp; friends</p><ul><li>First</li><li>Second</li></ul>'} />);
  expect(screen.getByText('Title')).toBeTruthy();
  expect(screen.getByText(/Hello/)).toBeTruthy();
  expect(screen.getByText(/First/)).toBeTruthy();
  expect(screen.getByText(/Second/)).toBeTruthy();
});

test('does not render scripts or embedded external content', () => {
  render(<PostBody html={'<p>Visible</p><script>bad script</script><iframe src="https://example.com">hidden frame</iframe>'} />);
  expect(screen.getByText('Visible')).toBeTruthy();
  expect(screen.queryByText(/bad script|hidden frame/)).toBeNull();
});
