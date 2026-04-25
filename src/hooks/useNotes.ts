import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface Note {
  id: string;
  title: string;
  content: any;
  canvas: any;
  tags: string[];
  favorite: boolean;
  created_at: string;
  updated_at: string;
}

export const useNotes = () => {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchNotes = async () => {
    try {
      const { data, error } = await supabase
        .from('notes')
        .select('*')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      setNotes((data || []) as Note[]);
    } catch (e: any) {
      toast.error('Failed to fetch notes');
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const createNote = async (): Promise<Note | null> => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error('Not authenticated');
      const { data, error } = await supabase
        .from('notes')
        .insert({
          user_id: userData.user.id,
          title: 'Untitled Note',
          content: {},
          canvas: {},
        })
        .select()
        .single();
      if (error) throw error;
      setNotes((prev) => [data as Note, ...prev]);
      return data as Note;
    } catch (e: any) {
      toast.error('Failed to create note');
      return null;
    }
  };

  const updateNote = async (id: string, patch: Partial<Note>) => {
    try {
      const { error } = await supabase.from('notes').update(patch).eq('id', id);
      if (error) throw error;
      setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
    } catch (e: any) {
      toast.error('Failed to save note');
    }
  };

  const deleteNote = async (id: string) => {
    try {
      const { error } = await supabase.from('notes').delete().eq('id', id);
      if (error) throw error;
      setNotes((prev) => prev.filter((n) => n.id !== id));
      toast.success('Note deleted');
    } catch (e: any) {
      toast.error('Failed to delete note');
    }
  };

  useEffect(() => {
    fetchNotes();
    const channel = supabase
      .channel(`notes-changes-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notes' },
        () => fetchNotes()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return { notes, loading, createNote, updateNote, deleteNote, refetch: fetchNotes };
};
