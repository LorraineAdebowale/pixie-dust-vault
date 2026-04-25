import { Tldraw, Editor, getSnapshot, loadSnapshot } from 'tldraw';
import 'tldraw/tldraw.css';
import { useEffect, useRef } from 'react';

interface Props {
  value: any;
  onChange: (snapshot: any) => void;
}

export const NoteCanvas = ({ value, onChange }: Props) => {
  const editorRef = useRef<Editor | null>(null);
  const lastSavedRef = useRef<string>('');
  const saveTimer = useRef<number | null>(null);

  const handleMount = (editor: Editor) => {
    editorRef.current = editor;
    if (value && value.document) {
      try {
        loadSnapshot(editor.store, value);
        lastSavedRef.current = JSON.stringify(value);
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
            onChange(snap);
          }
        }, 600);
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
