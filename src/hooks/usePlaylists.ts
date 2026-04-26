import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type SmartType = 'all' | 'favorites' | 'recent' | null;

export interface Playlist {
  id: string;
  title: string;
  description: string | null;
  color: string;
  icon: string;
  smart_type: SmartType;
  pinned: boolean;
  item_count: number;
  created_at: string;
  updated_at: string;
}

export const usePlaylists = () => {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPlaylists = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('playlists')
        .select('*, playlist_items(count)')
        .order('pinned', { ascending: false })
        .order('updated_at', { ascending: false });
      if (error) throw error;
      setPlaylists(
        (data || []).map((row: any) => ({
          id: row.id,
          title: row.title,
          description: row.description,
          color: row.color,
          icon: row.icon,
          smart_type: row.smart_type as SmartType,
          pinned: row.pinned,
          item_count: row.playlist_items?.[0]?.count ?? 0,
          created_at: row.created_at,
          updated_at: row.updated_at,
        }))
      );
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const createPlaylist = async (input: Partial<Playlist> = {}) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return null;
    const { data, error } = await supabase
      .from('playlists')
      .insert({
        user_id: userData.user.id,
        title: input.title ?? 'New playlist',
        description: input.description ?? null,
        color: input.color ?? 'ocean',
        icon: input.icon ?? 'ListMusic',
      })
      .select()
      .single();
    if (error) {
      toast.error('Could not create playlist');
      return null;
    }
    await fetchPlaylists();
    return data;
  };

  const renamePlaylist = async (id: string, title: string) => {
    const { error } = await supabase.from('playlists').update({ title }).eq('id', id);
    if (error) return toast.error('Could not rename');
    setPlaylists((p) => p.map((x) => (x.id === id ? { ...x, title } : x)));
  };

  const togglePin = async (id: string, pinned: boolean) => {
    const { error } = await supabase.from('playlists').update({ pinned: !pinned }).eq('id', id);
    if (error) return toast.error('Could not pin');
    await fetchPlaylists();
  };

  const deletePlaylist = async (id: string) => {
    const { error } = await supabase.from('playlists').delete().eq('id', id);
    if (error) return toast.error('Could not delete');
    setPlaylists((p) => p.filter((x) => x.id !== id));
    toast.success('Playlist removed');
  };

  const addToPlaylist = async (playlistId: string, fileId: string) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    const { error } = await supabase.from('playlist_items').insert({
      user_id: userData.user.id,
      playlist_id: playlistId,
      file_id: fileId,
    });
    if (error && !error.message.includes('duplicate')) {
      toast.error('Could not add');
      return;
    }
    toast.success('Added to playlist');
    await fetchPlaylists();
  };

  const removeFromPlaylist = async (playlistId: string, fileId: string) => {
    const { error } = await supabase
      .from('playlist_items')
      .delete()
      .eq('playlist_id', playlistId)
      .eq('file_id', fileId);
    if (error) return toast.error('Could not remove');
    await fetchPlaylists();
  };

  /** Get the file IDs in a playlist (manual playlists only). */
  const getPlaylistItems = async (playlistId: string): Promise<string[]> => {
    const { data, error } = await supabase
      .from('playlist_items')
      .select('file_id, position')
      .eq('playlist_id', playlistId)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) return [];
    return (data || []).map((r) => r.file_id);
  };

  useEffect(() => {
    fetchPlaylists();
  }, [fetchPlaylists]);

  return {
    playlists,
    loading,
    createPlaylist,
    renamePlaylist,
    togglePin,
    deletePlaylist,
    addToPlaylist,
    removeFromPlaylist,
    getPlaylistItems,
    refetch: fetchPlaylists,
  };
};
