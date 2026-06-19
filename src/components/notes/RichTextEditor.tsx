import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Underline } from '@tiptap/extension-underline';
import { TextStyle } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import { Highlight } from '@tiptap/extension-highlight';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { Placeholder } from '@tiptap/extension-placeholder';
import Image from '@tiptap/extension-image';
import { useEffect, useRef } from 'react';
import { uploadPastedImage } from '@/lib/uploadPastedImage';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  Bold, Italic, Underline as UnderlineIcon, Strikethrough,
  Heading1, Heading2, Heading3,
  List, ListOrdered, Table as TableIcon, Highlighter, Palette,
  Undo2, Redo2, Trash2, Plus, Minus,
} from 'lucide-react';

interface Props {
  value: any;
  onChange: (json: any) => void;
}

const TEXT_COLORS = ['#ffffff', '#a1a1aa', '#f472b6', '#60a5fa', '#34d399', '#fbbf24', '#f87171', '#c084fc'];
const HIGHLIGHT_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa', '#e9d5ff'];

const ToolbarBtn = ({
  active, onClick, title, children, disabled,
}: { active?: boolean; onClick: () => void; title: string; children: React.ReactNode; disabled?: boolean }) => (
  <Button
    type="button"
    variant="ghost"
    size="sm"
    onClick={onClick}
    title={title}
    disabled={disabled}
    className={cn(
      'h-7 w-7 p-0 rounded-sm',
      active && 'bg-primary/20 text-primary'
    )}
  >
    {children}
  </Button>
);

const Toolbar = ({ editor }: { editor: Editor }) => {
  const inTable = editor.isActive('table');
  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-border/50 bg-background/40 px-2 py-1.5 sticky top-0 z-10 backdrop-blur">
      <ToolbarBtn title="Undo" onClick={() => editor.chain().focus().undo().run()}><Undo2 className="w-3.5 h-3.5" /></ToolbarBtn>
      <ToolbarBtn title="Redo" onClick={() => editor.chain().focus().redo().run()}><Redo2 className="w-3.5 h-3.5" /></ToolbarBtn>
      <span className="mx-1 h-4 w-px bg-border/60" />

      <ToolbarBtn title="H1" active={editor.isActive('heading', { level: 1 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}><Heading1 className="w-3.5 h-3.5" /></ToolbarBtn>
      <ToolbarBtn title="H2" active={editor.isActive('heading', { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 className="w-3.5 h-3.5" /></ToolbarBtn>
      <ToolbarBtn title="H3" active={editor.isActive('heading', { level: 3 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 className="w-3.5 h-3.5" /></ToolbarBtn>

      <span className="mx-1 h-4 w-px bg-border/60" />

      <ToolbarBtn title="Bold" active={editor.isActive('bold')}
        onClick={() => editor.chain().focus().toggleBold().run()}><Bold className="w-3.5 h-3.5" /></ToolbarBtn>
      <ToolbarBtn title="Italic" active={editor.isActive('italic')}
        onClick={() => editor.chain().focus().toggleItalic().run()}><Italic className="w-3.5 h-3.5" /></ToolbarBtn>
      <ToolbarBtn title="Underline" active={editor.isActive('underline')}
        onClick={() => editor.chain().focus().toggleUnderline().run()}><UnderlineIcon className="w-3.5 h-3.5" /></ToolbarBtn>
      <ToolbarBtn title="Strike" active={editor.isActive('strike')}
        onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough className="w-3.5 h-3.5" /></ToolbarBtn>

      <span className="mx-1 h-4 w-px bg-border/60" />

      <ToolbarBtn title="Bullet list" active={editor.isActive('bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}><List className="w-3.5 h-3.5" /></ToolbarBtn>
      <ToolbarBtn title="Numbered list" active={editor.isActive('orderedList')}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered className="w-3.5 h-3.5" /></ToolbarBtn>

      <span className="mx-1 h-4 w-px bg-border/60" />

      {/* Text colors */}
      <div className="flex items-center gap-0.5 px-1">
        <Palette className="w-3.5 h-3.5 text-muted-foreground" />
        {TEXT_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            title={`Text ${c}`}
            onClick={() => editor.chain().focus().setColor(c).run()}
            className="h-3.5 w-3.5 rounded-full border border-border/60 hover:scale-110 transition-transform"
            style={{ backgroundColor: c }}
          />
        ))}
      </div>

      <span className="mx-1 h-4 w-px bg-border/60" />

      <div className="flex items-center gap-0.5 px-1">
        <Highlighter className="w-3.5 h-3.5 text-muted-foreground" />
        {HIGHLIGHT_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            title={`Highlight ${c}`}
            onClick={() => editor.chain().focus().toggleHighlight({ color: c }).run()}
            className="h-3.5 w-3.5 rounded-sm border border-border/60 hover:scale-110 transition-transform"
            style={{ backgroundColor: c }}
          />
        ))}
        <ToolbarBtn title="Clear highlight" onClick={() => editor.chain().focus().unsetHighlight().run()}>
          <Minus className="w-3 h-3" />
        </ToolbarBtn>
      </div>

      <span className="mx-1 h-4 w-px bg-border/60" />

      {/* Tables */}
      <ToolbarBtn title="Insert table" onClick={() =>
        editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
        <TableIcon className="w-3.5 h-3.5" />
      </ToolbarBtn>
      {inTable && (
        <>
          <ToolbarBtn title="Add row" onClick={() => editor.chain().focus().addRowAfter().run()}>
            <Plus className="w-3 h-3" />R
          </ToolbarBtn>
          <ToolbarBtn title="Add column" onClick={() => editor.chain().focus().addColumnAfter().run()}>
            <Plus className="w-3 h-3" />C
          </ToolbarBtn>
          <ToolbarBtn title="Delete row" onClick={() => editor.chain().focus().deleteRow().run()}>
            <Minus className="w-3 h-3" />R
          </ToolbarBtn>
          <ToolbarBtn title="Delete column" onClick={() => editor.chain().focus().deleteColumn().run()}>
            <Minus className="w-3 h-3" />C
          </ToolbarBtn>
          <ToolbarBtn title="Delete table" onClick={() => editor.chain().focus().deleteTable().run()}>
            <Trash2 className="w-3.5 h-3.5" />
          </ToolbarBtn>
        </>
      )}
    </div>
  );
};

export const RichTextEditor = ({ value, onChange }: Props) => {
  const lastEmitted = useRef<string>('');

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Image.configure({ inline: false, HTMLAttributes: { class: 'rounded-xl shadow-md my-4 max-w-full' } }),
      Placeholder.configure({ placeholder: 'Start typing… ⌘B bold · ⌘I italic · paste a screenshot to embed.' }),
    ],
    content: value && Object.keys(value || {}).length ? value : '',
    editorProps: {
      attributes: {
        class: 'prose-notes focus:outline-none min-h-[60vh] px-4 sm:px-6 py-4',
      },
      handlePaste: (view, event) => {
        const items = (event as ClipboardEvent).clipboardData?.items;
        if (!items) return false;
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          if (it.kind === 'file' && it.type.startsWith('image/')) {
            const file = it.getAsFile();
            if (!file) continue;
            event.preventDefault();
            (async () => {
              const res = await uploadPastedImage(file);
              if (!res) {
                toast.error('Could not upload pasted image');
                return;
              }
              const node = view.state.schema.nodes.image.create({
                src: res.url,
                alt: file.name || 'Pasted image',
              });
              view.dispatch(view.state.tr.replaceSelectionWith(node));
            })();
            return true;
          }
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => {
      const json = editor.getJSON();
      const str = JSON.stringify(json);
      if (str !== lastEmitted.current) {
        lastEmitted.current = str;
        onChange(json);
      }
    },
  });

  // Sync external value (e.g. switching notes)
  useEffect(() => {
    if (!editor) return;
    const incoming = value && Object.keys(value || {}).length ? value : { type: 'doc', content: [{ type: 'paragraph' }] };
    const incomingStr = JSON.stringify(incoming);
    if (incomingStr !== JSON.stringify(editor.getJSON())) {
      lastEmitted.current = incomingStr;
      editor.commands.setContent(incoming, { emitUpdate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, value]);

  if (!editor) return null;

  return (
    <div className="flex flex-col h-full">
      <Toolbar editor={editor} />
      <div className="flex-1 overflow-auto">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
};
