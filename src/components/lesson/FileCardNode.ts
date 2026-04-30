import { Node, mergeAttributes } from '@tiptap/core';

/**
 * Tiptap inline-block node that renders an uploaded file (PDF, document,
 * audio, video, etc.) as a clickable "file card" — icon + filename + meta —
 * inside the editor. Clicking opens the file's content page (`/c/:id`),
 * where the user can preview or download it.
 *
 * HTML shape (round-trips through files.body):
 *   <a data-type="file-card"
 *      data-id="..."  data-kind="document" data-mime="application/pdf"
 *      data-size="123456"
 *      href="/c/<id>" class="lesson-file-card">
 *     File name.pdf
 *   </a>
 */
export interface FileCardAttrs {
  id: string;
  href: string;
  name: string;
  kind: string; // 'document' | 'video' | 'audio' | 'bookmark' | 'file'
  mime?: string | null;
  size?: string | null;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    fileCard: {
      insertFileCard: (attrs: FileCardAttrs) => ReturnType;
    };
  }
}

export const FileCardNode = Node.create({
  name: 'fileCard',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  inline: false,

  addAttributes() {
    return {
      id: { default: '' },
      href: { default: '#' },
      name: { default: 'File' },
      kind: { default: 'file' },
      mime: { default: null },
      size: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'a[data-type="file-card"]',
        getAttrs: (el) => {
          const e = el as HTMLElement;
          return {
            id: e.getAttribute('data-id') || '',
            href: e.getAttribute('href') || '#',
            name: e.textContent?.trim() || e.getAttribute('data-name') || 'File',
            kind: e.getAttribute('data-kind') || 'file',
            mime: e.getAttribute('data-mime'),
            size: e.getAttribute('data-size'),
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes, node }) {
    const { id, href, name, kind, mime, size } = node.attrs as FileCardAttrs;
    return [
      'a',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'file-card',
        'data-id': id,
        'data-kind': kind,
        'data-mime': mime ?? '',
        'data-size': size ?? '',
        'data-name': name,
        href,
        target: '_blank',
        rel: 'noopener noreferrer',
        class: 'lesson-file-card',
      }),
      name,
    ];
  },

  addCommands() {
    return {
      insertFileCard:
        (attrs: FileCardAttrs) =>
        ({ chain }) =>
          chain()
            .insertContent({ type: this.name, attrs })
            .run(),
    };
  },
});
