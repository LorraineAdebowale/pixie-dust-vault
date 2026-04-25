import { useEffect, useRef, useState } from 'react';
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
  // Track notes that this client just saved — skip realtime echoes for them
  // Map: noteId -> timestamp (ms) of the local save
  const localEchoSkip = useRef<Map<string, number>>(new Map());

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
      localEchoSkip.current.set(data.id, Date.now());
      setNotes((prev) => [data as Note, ...prev]);
      return data as Note;
    } catch (e: any) {
      toast.error('Failed to create note');
      return null;
    }
  };

  const updateNote = async (id: string, patch: Partial<Note>) => {
    // Optimistic local update
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
    localEchoSkip.current.set(id, Date.now());
    try {
      const { error } = await supabase.from('notes').update(patch).eq('id', id);
      if (error) throw error;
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
        (payload) => {
          const row: any = payload.new || payload.old;
          const id = row?.id;
          // Skip echoes from our own recent saves (within 3s)
          if (id) {
            const ts = localEchoSkip.current.get(id);
            if (ts && Date.now() - ts < 3000) {
              return;
            }
          }
          if (payload.eventType === 'DELETE') {
            setNotes((prev) => prev.filter((n) => n.id !== id));
          } else if (payload.eventType === 'INSERT') {
            setNotes((prev) =>
              prev.some((n) => n.id === id) ? prev : [payload.new as Note, ...prev]
            );
          } else if (payload.eventType === 'UPDATE') {
            setNotes((prev) =>
              prev.map((n) => (n.id === id ? { ...n, ...(payload.new as Note) } : n))
            );
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return { notes, loading, createNote, updateNote, deleteNote, refetch: fetchNotes };
};
