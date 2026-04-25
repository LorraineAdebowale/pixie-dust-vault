import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

/**
 * Notes are stored as files (`type = 'note'` or `type = 'canvas'`) in the
 * shared file system. Their content (Tiptap JSON / tldraw snapshot) lives as
 * a JSON blob in Storage at `{user_id}/{type}/{uuid}.json`.
 */

export type NoteKind = 'note' | 'canvas';

export interface Note {
  id: string;
  title: string;
  kind: NoteKind;
  storage_path: string;
  tags: string[];
  favorite: boolean;
  created_at: string;
  updated_at: string;
  /** Lazily loaded JSON payload from storage. */
  payload?: any;
}

const blobFromJson = (data: any) =>
  new Blob([JSON.stringify(data ?? {})], { type: 'application/json' });

export const useNotes = () => {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  // Skip realtime echoes from our own recent saves
  const localEchoSkip = useRef<Map<string, number>>(new Map());

  const fetchNotes = async () => {
    try {
      const { data, error } = await supabase
        .from('files')
        .select('*')
        .in('type', ['note', 'canvas'])
        .order('updated_at', { ascending: false });
      if (error) throw error;
      setNotes(
        (data || []).map((row) => ({
          id: row.id,
          title: row.name,
          kind: row.type as NoteKind,
          storage_path: row.storage_path,
          tags: row.tags || [],
          favorite: !!row.favorite,
          created_at: row.created_at,
          updated_at: row.updated_at,
        }))
      );
    } catch (e: any) {
      toast.error('Failed to fetch notes');
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  /** Load the JSON payload for a note from Storage. */
  const loadPayload = async (note: Note): Promise<any> => {
    try {
      const { data: signed, error } = await supabase.storage
        .from('files')
        .createSignedUrl(note.storage_path, 3600);
      if (error) throw error;
      const res = await fetch(signed.signedUrl);
      return await res.json();
    } catch (e) {
      console.warn('Failed to load note payload', e);
      return {};
    }
  };

  const createNote = async (kind: NoteKind): Promise<Note | null> => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error('Not authenticated');
      const userId = userData.user.id;
      const id = crypto.randomUUID();
      const storage_path = `${userId}/${kind}/${id}.json`;
      const initial = blobFromJson({});
      const title = kind === 'canvas' ? 'Untitled Canvas' : 'Untitled Note';

      const { error: upErr } = await supabase.storage
        .from('files')
        .upload(storage_path, initial, {
          contentType: 'application/json',
          upsert: false,
        });
      if (upErr) throw upErr;

      const { data, error } = await supabase
        .from('files')
        .insert({
          user_id: userId,
          name: title,
          type: kind,
          size: initial.size,
          storage_path,
        })
        .select()
        .single();
      if (error) throw error;

      const note: Note = {
        id: data.id,
        title: data.name,
        kind: data.type as NoteKind,
        storage_path: data.storage_path,
        tags: data.tags || [],
        favorite: !!data.favorite,
        created_at: data.created_at,
        updated_at: data.updated_at,
        payload: {},
      };
      localEchoSkip.current.set(note.id, Date.now());
      setNotes((prev) => [note, ...prev]);
      return note;
    } catch (e: any) {
      toast.error('Failed to create');
      console.error(e);
      return null;
    }
  };

  /** Update title / tags / favorite metadata (DB row only). */
  const updateNoteMeta = async (
    id: string,
    patch: Partial<Pick<Note, 'title' | 'tags' | 'favorite'>>
  ) => {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
    localEchoSkip.current.set(id, Date.now());
    try {
      const dbPatch: { name?: string; tags?: string[]; favorite?: boolean } = {};
      if (patch.title !== undefined) dbPatch.name = patch.title;
      if (patch.tags !== undefined) dbPatch.tags = patch.tags;
      if (patch.favorite !== undefined) dbPatch.favorite = patch.favorite;
      const { error } = await supabase.from('files').update(dbPatch).eq('id', id);
      if (error) throw error;
    } catch (e) {
      toast.error('Failed to save');
    }
  };

  /** Save the JSON payload for a note (Storage + bump updated_at + size). */
  const saveNotePayload = async (note: Note, payload: any) => {
    localEchoSkip.current.set(note.id, Date.now());
    try {
      const blob = blobFromJson(payload);
      const { error: upErr } = await supabase.storage
        .from('files')
        .upload(note.storage_path, blob, {
          contentType: 'application/json',
          upsert: true,
        });
      if (upErr) throw upErr;
      // Touch the row so updated_at + size reflect the latest save
      await supabase
        .from('files')
        .update({ size: blob.size, updated_at: new Date().toISOString() })
        .eq('id', note.id);
      setNotes((prev) =>
        prev.map((n) => (n.id === note.id ? { ...n, payload } : n))
      );
    } catch (e) {
      toast.error('Failed to save');
      console.error(e);
    }
  };

  const deleteNote = async (id: string) => {
    try {
      const note = notes.find((n) => n.id === id);
      if (note) {
        await supabase.storage.from('files').remove([note.storage_path]);
      }
      const { error } = await supabase.from('files').delete().eq('id', id);
      if (error) throw error;
      setNotes((prev) => prev.filter((n) => n.id !== id));
      toast.success('Deleted');
    } catch (e) {
      toast.error('Failed to delete');
    }
  };

  useEffect(() => {
    fetchNotes();
    const channel = supabase
      .channel(`files-notes-changes-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'files' },
        (payload) => {
          const row: any = payload.new || payload.old;
          if (!row) return;
          // Only react to note/canvas rows
          const newType = (payload.new as any)?.type;
          const oldType = (payload.old as any)?.type;
          if (
            newType !== 'note' && newType !== 'canvas' &&
            oldType !== 'note' && oldType !== 'canvas'
          ) return;

          const id = row.id;
          const ts = localEchoSkip.current.get(id);
          if (ts && Date.now() - ts < 3000) return;

          if (payload.eventType === 'DELETE') {
            setNotes((prev) => prev.filter((n) => n.id !== id));
          } else if (payload.eventType === 'INSERT') {
            const r: any = payload.new;
            setNotes((prev) =>
              prev.some((n) => n.id === id)
                ? prev
                : [
                    {
                      id: r.id,
                      title: r.name,
                      kind: r.type,
                      storage_path: r.storage_path,
                      tags: r.tags || [],
                      favorite: !!r.favorite,
                      created_at: r.created_at,
                      updated_at: r.updated_at,
                    },
                    ...prev,
                  ]
            );
          } else if (payload.eventType === 'UPDATE') {
            const r: any = payload.new;
            setNotes((prev) =>
              prev.map((n) =>
                n.id === id
                  ? {
                      ...n,
                      title: r.name,
                      tags: r.tags || [],
                      favorite: !!r.favorite,
                      updated_at: r.updated_at,
                    }
                  : n
              )
            );
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return {
    notes,
    loading,
    createNote,
    updateNoteMeta,
    saveNotePayload,
    loadPayload,
    deleteNote,
    refetch: fetchNotes,
  };
};
