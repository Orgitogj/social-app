import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react-native';
import Avatar from '@/components/Avatar';

const mockSignedUrl = jest.fn();
jest.mock('@/contexts/AuthContexts', () => ({ useAuth: () => ({ authUser: { id: 'viewer' } }) }));
jest.mock('@/lib/supabase', () => ({ supabase: { storage: { from: () => ({ createSignedUrl: (...args: unknown[]) => mockSignedUrl(...args) }) } } }));
jest.mock('expo-image', () => ({ Image: (props: object) => { const React = require('react'); const { Image } = require('react-native'); return React.createElement(Image, { ...props, testID: 'avatar' }); } }));

function renderAvatar(uri: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const view = render(<QueryClientProvider client={client}><Avatar uri={uri} /></QueryClientProvider>);
  return { ...view, client };
}

beforeEach(() => { mockSignedUrl.mockReset(); });

test('loads private avatar paths with a short-lived signed URL', async () => {
  mockSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed.example/avatar' }, error: null });
  const view = renderAvatar('owner/profiles/photo.jpg');
  await waitFor(() => expect(screen.getByTestId('avatar').props.source).toEqual({ uri: 'https://signed.example/avatar' }));
  expect(mockSignedUrl).toHaveBeenCalledWith('owner/profiles/photo.jpg', 300);
  view.unmount();
  view.client.clear();
});

test('uses the default image if signing is denied', async () => {
  mockSignedUrl.mockResolvedValue({ data: null, error: new Error('denied') });
  const view = renderAvatar('owner/profiles/photo.jpg');
  await waitFor(() => expect(mockSignedUrl).toHaveBeenCalled());
  expect(screen.getByTestId('avatar').props.source).not.toEqual({ uri: 'owner/profiles/photo.jpg' });
  view.unmount();
  view.client.clear();
});

test('shows local previews without requesting a signed URL', () => {
  const view = renderAvatar('file:///picked.jpg');
  expect(screen.getByTestId('avatar').props.source).toEqual({ uri: 'file:///picked.jpg' });
  expect(mockSignedUrl).not.toHaveBeenCalled();
  view.unmount();
  view.client.clear();
});
