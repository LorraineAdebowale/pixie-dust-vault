import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Link from '@tiptap/extension-link';
import { TextStyle } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import Image from '@tiptap/extension-image';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { AssetPickerDialog, type PickedAsset } from './AssetPickerDialog';
import { FileCardNode } from './FileCardNode';
import { uploadPastedImage } from '@/lib/uploadPastedImage';
import { toast } from 'sonner';
import {
  Bold,
  Italic,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link2,
  Table as TableIcon,
  Palette,
  Image as ImageIcon,
  Undo2,
  Redo2,
} from 'lucide-react';

interface Props {
  /** Clean HTML string saved to files.body */
  value: string;
  onChange: (html: string) => void;
  autoFocus?: boolean;
}

const TEXT_COLORS = [
  { label: 'Default', value: 'inherit' },
  { label: 'Slate', value: '#64748b' },
  { label: 'Rose', value: '#e11d48' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Sky', value: '#0284c7' },
  { label: 'Violet', value: '#7c3aed' },
];

const ToolbarBtn = ({
  active,
  onClick,
  title,
  children,
  disabled,
}: {
  active?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
  disabled?: boolean;
}) => (
  <Button
    type="button"
    variant="ghost"
    size="sm"
    onClick={onClick}
    title={title}
    disabled={disabled}
    className={cn(
      'h-8 w-8 p-0 rounded-md text-foreground/70 hover:text-foreground',
      active && 'bg-foreground/10 text-foreground'
    )}
  >
    {children}
  </Button>
);

const Toolbar = ({
  editor,
  onInsertAsset,
}: {
  editor: Editor;
  onInsertAsset: () => void;
}) => {
  const [colorOpen, setColorOpen] = useState(false);

  const setLink = () => {
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Link URL', prev ?? 'https://');
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  };

  return (
    <div className="sticky top-[57px] z-10 bg-background/90 backdrop-blur border-b border-border/60">
      <div className="max-w-4xl mx-auto px-2 py-1.5 flex flex-wrap items-center gap-0.5">
        <ToolbarBtn title="Undo" onClick={() => editor.chain().focus().undo().run()}>
          <Undo2 className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Redo" onClick={() => editor.chain().focus().redo().run()}>
          <Redo2 className="w-4 h-4" />
        </ToolbarBtn>

        <span className="mx-1 h-5 w-px bg-border/60" />

        <ToolbarBtn
          title="Heading 1"
          active={editor.isActive('heading', { level: 1 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Heading 2"
          active={editor.isActive('heading', { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Heading 3"
          active={editor.isActive('heading', { level: 3 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 className="w-4 h-4" />
        </ToolbarBtn>

        <span className="mx-1 h-5 w-px bg-border/60" />

        <ToolbarBtn
          title="Bold"
          active={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Italic"
          active={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="w-4 h-4" />
        </ToolbarBtn>

        <span className="mx-1 h-5 w-px bg-border/60" />

        <ToolbarBtn
          title="Bullet list"
          active={editor.isActive('bulletList')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Numbered list"
          active={editor.isActive('orderedList')}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Blockquote"
          active={editor.isActive('blockquote')}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote className="w-4 h-4" />
        </ToolbarBtn>

        <span className="mx-1 h-5 w-px bg-border/60" />

        <ToolbarBtn title="Link" active={editor.isActive('link')} onClick={setLink}>
          <Link2 className="w-4 h-4" />
        </ToolbarBtn>

        {/* Text color */}
        <div className="relative">
          <ToolbarBtn title="Text color" onClick={() => setColorOpen((s) => !s)}>
            <Palette className="w-4 h-4" />
          </ToolbarBtn>
          {colorOpen && (
            <div
              className="absolute top-full mt-1 left-0 z-20 bg-popover border border-border rounded-md shadow-lg p-1.5 flex gap-1"
              onMouseLeave={() => setColorOpen(false)}
            >
              {TEXT_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => {
                    if (c.value === 'inherit') editor.chain().focus().unsetColor().run();
                    else editor.chain().focus().setColor(c.value).run();
                    setColorOpen(false);
                  }}
                  className="h-5 w-5 rounded-full border border-border/60 hover:scale-110 transition-transform"
                  style={{
                    background:
                      c.value === 'inherit'
                        ? 'repeating-linear-gradient(45deg,#ddd 0 4px,#fff 4px 8px)'
                        : c.value,
                  }}
                />
              ))}
            </div>
          )}
        </div>

        <ToolbarBtn
          title="Insert table"
          onClick={() =>
            editor
              .chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run()
          }
        >
          <TableIcon className="w-4 h-4" />
        </ToolbarBtn>

        <span className="mx-1 h-5 w-px bg-border/60" />

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onInsertAsset}
          className="h-8 gap-1.5 text-xs"
          title="Insert image or canvas from library"
        >
          <ImageIcon className="w-4 h-4" />
          Insert asset
        </Button>
      </div>
    </div>
  );
};

export const AssetEditor = ({ value, onChange, autoFocus = false }: Props) => {
  const lastEmitted = useRef<string>(value || '');
  const [pickerOpen, setPickerOpen] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({ placeholder: 'Start creating here...' }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      TextStyle,
      Color,
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Image.configure({
        inline: false,
        HTMLAttributes: { class: 'rounded-xl shadow-md my-6' },
      }),
      FileCardNode,
    ],
    content: value || '',
    editorProps: {
      attributes: {
        class: 'asset-editor focus:outline-none',
      },
      // Paste a screenshot / image directly from the clipboard → upload it
      // to storage and insert as an inline image node. Non-image pastes
      // fall through to tiptap's defaults.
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
      // Drop a library item / external URL as a hyperlink, or as an inline
      // image when the dropped data is an image URL. Tiptap's defaults
      // ignore plain text/uri-list drops, which is why dragging a card from
      // the library used to seemingly do nothing.
      handleDrop: (view, event) => {
        const dt = (event as DragEvent).dataTransfer;
        if (!dt) return false;
        const json = dt.getData('application/x-lovable-asset');
        const uriList = dt.getData('text/uri-list');
        const plain = dt.getData('text/plain');
        let asset: { url: string; name?: string; kind?: string } | null = null;
        if (json) {
          try {
            asset = JSON.parse(json);
          } catch {
            asset = null;
          }
        }
        // Prefer the structured asset payload. Otherwise fall back to a
        // dropped URL (uri-list wins; plain text only if it looks like a URL).
        const fallbackUrl =
          (uriList && uriList.split('\n').map((s) => s.trim()).find((s) => /^https?:\/\//i.test(s))) ||
          (plain && /^https?:\/\//i.test(plain.trim()) ? plain.trim() : '');
        const url = asset?.url || fallbackUrl;
        if (!url) return false;

        event.preventDefault();
        const isImage =
          asset?.kind === 'image' ||
          /\.(png|jpe?g|gif|webp|svg|avif)(\?|$)/i.test(url);
        const isFileCard =
          asset?.kind === 'document' ||
          asset?.kind === 'video' ||
          asset?.kind === 'audio' ||
          asset?.kind === 'bookmark' ||
          asset?.kind === 'file';
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        const tr = view.state.tr;
        const label =
          asset?.name ||
          (plain && !/^https?:\/\//i.test(plain.trim()) ? plain.trim() : '') ||
          url;
        if (isImage) {
          const node = view.state.schema.nodes.image.create({ src: url, alt: label });
          if (pos !== undefined) tr.insert(pos, node);
          else tr.replaceSelectionWith(node);
        } else if (isFileCard && view.state.schema.nodes.fileCard) {
          const node = view.state.schema.nodes.fileCard.create({
            id: (asset as any)?.id ?? '',
            href: url,
            name: label,
            kind: asset?.kind ?? 'file',
            mime: (asset as any)?.mime ?? null,
            size: (asset as any)?.size ?? null,
          });
          if (pos !== undefined) tr.insert(pos, node);
          else tr.replaceSelectionWith(node);
        } else {
          const linkMark = view.state.schema.marks.link.create({ href: url });
          const text = view.state.schema.text(label, [linkMark]);
          if (pos !== undefined) tr.insert(pos, text);
          else tr.replaceSelectionWith(text);
        }
        view.dispatch(tr);
        return true;
      },
    },
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      if (html !== lastEmitted.current) {
        lastEmitted.current = html;
        onChange(html);
      }
    },
  });

  // Sync external value changes (e.g. switching assets)
  useEffect(() => {
    if (!editor) return;
    const incoming = value || '';
    if (incoming !== editor.getHTML()) {
      lastEmitted.current = incoming;
      editor.commands.setContent(incoming || '<p></p>', { emitUpdate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, value]);

  useEffect(() => {
    if (!editor || !autoFocus) return;
    const id = window.setTimeout(() => editor.commands.focus('end'), 0);
    return () => window.clearTimeout(id);
  }, [editor, autoFocus]);

  if (!editor) return null;

  const insertAsset = (asset: PickedAsset) => {
    if (asset.kind === 'image') {
      editor
        .chain()
        .focus()
        .setImage({ src: asset.url, alt: asset.alt ?? asset.name })
        .run();
      return;
    }
    const label = asset.name || asset.url;
    // Uploaded files (documents, video, audio, bookmarks) → file card node
    if (
      asset.kind === 'document' ||
      asset.kind === 'video' ||
      asset.kind === 'audio' ||
      asset.kind === 'link'
    ) {
      // 'link' (bookmark) → still hyperlink to keep external URL behaviour
      if (asset.kind === 'link') {
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'text',
            text: label,
            marks: [{ type: 'link', attrs: { href: asset.url } }],
          })
          .run();
        return;
      }
      editor.commands.insertFileCard({
        id: asset.id,
        href: asset.url,
        name: label,
        kind: asset.kind,
        mime: null,
        size: null,
      });
      return;
    }
    // Notes / canvases → simple hyperlink
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'text',
        text: label,
        marks: [{ type: 'link', attrs: { href: asset.url } }],
      })
      .run();
  };

  return (
    <div className="flex flex-col">
      <Toolbar editor={editor} onInsertAsset={() => setPickerOpen(true)} />
      <div className="bg-background">
        <EditorContent editor={editor} />
      </div>
      <AssetPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={insertAsset}
      />
    </div>
  );
};
