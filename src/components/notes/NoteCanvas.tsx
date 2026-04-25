import { Tldraw, Editor, getSnapshot, loadSnapshot } from 'tldraw';
import 'tldraw/tldraw.css';
import { useEffect, useRef } from 'react';

interface Props {
  value: any;
  onChange: (snapshot: any) => void;
}

/**
 * NoteCanvas — wraps tldraw and persists snapshots via debounced autosave.
 * IMPORTANT: We intentionally ignore further `value` prop changes after mount.
 * The parent should remount this component (via `key`) when switching notes.
 * This prevents the canvas from re-loading mid-drawing (which caused the glitch).
 */
export const NoteCanvas = ({ value, onChange }: Props) => {
  const editorRef = useRef<Editor | null>(null);
  const lastSavedRef = useRef<string>('');
  const saveTimer = useRef<number | null>(null);
  const initialValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const handleMount = (editor: Editor) => {
    editorRef.current = editor;
    const initial = initialValueRef.current;
    if (initial && initial.document) {
      try {
        loadSnapshot(editor.store, initial);
        lastSavedRef.current = JSON.stringify(initial);
      } catch (e) {
        console.warn('Failed to load canvas snapshot', e);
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
        }, 800);
      },
      { source: 'user', scope: 'all' }
    );

    return () => unsub();
  };

  useEffect(() => {
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, []);

  return (
    <div className="absolute inset-0">
      <Tldraw onMount={handleMount} />
    </div>
  );
};
