/**
 * Legacy note payload → clean HTML.
 *
 * Notes created before the universal Content overhaul stored their Tiptap
 * document as a JSON blob in Supabase Storage (not in `files.body`). Calling
 * code uses this helper to lift that JSON back into the HTML world that the
 * new editor + renderer expect.
 *
 * Accepted shapes (in order of preference):
 *   1. { html: "<p>…</p>" }                              → return as-is
 *   2. { doc: ProseMirrorJSON }  / ProseMirrorJSON       → generateHTML(doc)
 *   3. { content: "<p>…</p>" }   plain string            → return as-is
 * Anything else returns ''.
 */

import { generateHTML } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import { TextStyle } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import Image from '@tiptap/extension-image';

const EXTS = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
  Link,
  TextStyle,
  Color,
  Table,
  TableRow,
  TableHeader,
  TableCell,
  Image,
];

const looksLikePmDoc = (v: any) =>
  v && typeof v === 'object' && v.type === 'doc' && Array.isArray(v.content);

export const legacyPayloadToHtml = (payload: any): string => {
  if (!payload) return '';
  try {
    if (typeof payload === 'string') return payload;
    if (typeof payload.html === 'string' && payload.html.trim()) return payload.html;
    if (typeof payload.content === 'string' && payload.content.trim().startsWith('<'))
      return payload.content;
    const doc = looksLikePmDoc(payload)
      ? payload
      : looksLikePmDoc(payload.doc)
      ? payload.doc
      : looksLikePmDoc(payload.content)
      ? payload.content
      : null;
    if (doc) return generateHTML(doc, EXTS);
  } catch (e) {
    console.warn('legacyPayloadToHtml failed', e);
  }
  return '';
};
