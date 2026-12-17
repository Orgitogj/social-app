import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { collectPages } from './pagination.ts';

Deno.serve(async request => {
  const authorization = request.headers.get('Authorization');
  if (!authorization) return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401 });
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } } });
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401 });
  const service = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const payload = await request.json().catch(() => ({}));
  if (payload.action === 'export') {
    const collect = (table: string, columns: string, key: string, filter: (query: any) => any) => collectPages(cursor => {
      let query = filter(service.from(table).select(columns)).order(key, { ascending: true }).limit(100);
      if (cursor) query = query.gt(key, cursor);
      return query;
    }, key);
    try {
    const [profile, privateProfile, posts, comments, follows, bookmarks, notifications, conversations, messages, messageReactions, hiddenMessages, preferences, reports, closeFriends, stories, storyViews, storyMentions] = await Promise.all([
      service.from('users').select('id,name,username,image,bio,location,is_private,created_at,updated_at').eq('id', user.id).maybeSingle(),
      service.from('user_private').select('id,phoneNumber,address,language,allow_messages,created_at,updated_at').eq('id', user.id).maybeSingle(),
      collect('posts', '*', 'id', query => query.eq('userId', user.id)),
      collect('comments', '*', 'id', query => query.eq('userId', user.id)),
      collect('follows', '*', 'id', query => query.or(`follower_id.eq.${user.id},following_id.eq.${user.id}`)),
      collect('bookmarks', '*', 'id', query => query.eq('userId', user.id)),
      collect('notifications', '*', 'id', query => query.eq('receiverId', user.id)),
      collect('conversation_members', 'conversation_id', 'conversation_id', query => query.eq('userId', user.id)),
      collect('messages', '*', 'id', query => query.eq('userId', user.id)),
      collect('message_reactions', '*', 'message_id', query => query.eq('userId', user.id)),
      collect('message_hidden_for_users', '*', 'message_id', query => query.eq('userId', user.id)),
      service.from('notification_preferences').select('*').eq('userId', user.id).maybeSingle(),
      collect('reports', '*', 'id', query => query.eq('reporter_id', user.id)),
      collect('close_friends', 'friend_id,created_at', 'friend_id', query => query.eq('owner_id', user.id)),
      collect('stories', '*', 'id', query => query.eq('author_id', user.id)),
      collect('story_views', 'story_id,viewed_at', 'story_id', query => query.eq('viewer_id', user.id)),
      collect('story_mentions', 'story_id,created_at', 'story_id', query => query.eq('user_id', user.id)),
    ]);
    if (profile.error || privateProfile.error || preferences.error) throw new Error('Account export query failed');
    return new Response(JSON.stringify({ exported_at: new Date().toISOString(), auth_user: { id: user.id, email: user.email, created_at: user.created_at }, profile: profile.data, private_profile: privateProfile.data, posts, comments, follows, bookmarks, notifications, conversations, messages, message_reactions: messageReactions, hidden_messages: hiddenMessages, notification_preferences: preferences.data, reports, close_friends: closeFriends, stories, story_views: storyViews, story_mentions: storyMentions }), { headers: { 'content-type': 'application/json' } });
    } catch {
      return new Response(JSON.stringify({ error: 'Account export failed' }), { status: 500, headers: { 'content-type': 'application/json' } });
    }
  }
  if (payload.action === 'delete') {
    const { error: deleteError } = await service.auth.admin.deleteUser(user.id);
    if (deleteError) return new Response(JSON.stringify({ error: 'Account deletion failed' }), { status: 500 });
    return new Response(JSON.stringify({ deleted: true }), { headers: { 'content-type': 'application/json' } });
  }
  return new Response(JSON.stringify({ error: 'Unknown action' }), { status: 400 });
});
