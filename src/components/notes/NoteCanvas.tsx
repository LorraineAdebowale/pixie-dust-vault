import { Tldraw, Editor, getSnapshot, loadSnapshot } from 'tldraw';
import 'tldraw/tldraw.css';
import { useCallback, useEffect, useRef } from 'react';

interface Props {
  value: any;
  onChange: (snapshot: any) => void;
}

/**
 * NoteCanvas — wraps tldraw and persists snapshots via debounced autosave.
 * The initial snapshot is loaded exactly once per mounted canvas. Parent updates
 * must never reload the tldraw store while the user is drawing.
 */
export const NoteCanvas = ({ value, onChange }: Props) => {
  const editorRef = useRef<Editor | null>(null);
  const lastSavedRef = useRef<string>('');
  const saveTimer = useRef<number | null>(null);
  const initialValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const loadedRef = useRef(false);
  onChangeRef.current = onChange;

  const handleMount = useCallback((editor: Editor) => {
    editorRef.current = editor;

    if (!loadedRef.current) {
      loadedRef.current = true;
      const initial = initialValueRef.current;
      if (initial && initial.document) {
        try {
          loadSnapshot(editor.store, initial);
          lastSavedRef.current = JSON.stringify(initial);
        } catch (e) {
          console.warn('Failed to load canvas snapshot', e);
        }
      }
    }

    const unsub = editor.store.listen(
      () => {
        if (saveTimer.current) window.clearTimeout(saveTimer.current);
        saveTimer.current = window.setTimeout(() => {
          if (!editorRef.current) return;
          const snap = getSnapshot(editorRef.current.store);
          const str = JSON.stringify(snap);
          if (str !== lastSavedRef.current) {
            lastSavedRef.current = str;
            onChangeRef.current(snap);
          }
        }, 1500);
      },
      { source: 'user', scope: 'all' }
    );

    return () => unsub();
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, []);

  return (
    <div className="absolute inset-0 h-full min-h-0 w-full overflow-hidden">
      <Tldraw onMount={handleMount} />
    </div>
  );
};
