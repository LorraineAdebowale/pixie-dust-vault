import {
  FileText,
  Image as ImageIcon,
  Video,
  Music,
  Bookmark,
  StickyNote,
  PenLine,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FileItem } from '@/components/FileCard';

interface Props {
  file: Pick<FileItem, 'name' | 'type'> & { bodySnippet?: string | null };
  className?: string;
}

/**
 * Pretty fallback used when a file has no real thumbnail. Renders a typed
 * gradient card with a large watermark icon and the file's title (plus a
 * short snippet for notes). Far nicer than the generic "no preview" tile.
 */
export const TitleThumbnail = ({ file, className }: Props) => {
  const cfg = getStyle(file.type);
  const Icon = cfg.Icon;
  // Strip extension from displayed title (it already shows below the card)
  const displayName = file.name.replace(/\.[^.]+$/, '');
  const snippet = sanitizeSnippet(file.bodySnippet);

  return (
    <div
      className={cn(
        'relative w-full h-full overflow-hidden flex flex-col justify-between p-3',
        cfg.bg,
        className,
      )}
    >
      {/* Large watermark icon */}
      <Icon
        className={cn(
          'absolute -right-4 -bottom-4 pointer-events-none select-none opacity-15',
          cfg.icon,
        )}
        style={{ width: '70%', height: '70%' }}
        strokeWidth={1.25}
      />

      {/* Small badge icon top-left for type cue */}
      <div
        className={cn(
          'relative z-10 inline-flex items-center justify-center w-7 h-7 rounded-md bg-black/30 backdrop-blur-sm',
          cfg.icon,
        )}
      >
        <Icon className="w-4 h-4" />
      </div>

      {/* Title + optional snippet */}
      <div className="relative z-10 space-y-1">
        <p
          className={cn(
            'font-semibold text-sm leading-tight text-white drop-shadow-sm',
            'line-clamp-3 break-words',
          )}
          title={displayName}
        >
          {displayName}
        </p>
        {snippet && (
          <p className="text-[11px] leading-snug text-white/75 line-clamp-3 break-words">
            {snippet}
          </p>
        )}
      </div>
    </div>
  );
};

const getStyle = (type: FileItem['type']) => {
  switch (type) {
    case 'image':
      return { Icon: ImageIcon, bg: 'bg-gradient-to-br from-emerald-500/40 to-emerald-900/60', icon: 'text-emerald-100' };
    case 'video':
      return { Icon: Video, bg: 'bg-gradient-to-br from-purple-500/40 to-purple-900/60', icon: 'text-purple-100' };
    case 'audio':
      return { Icon: Music, bg: 'bg-gradient-to-br from-orange-500/40 to-orange-900/60', icon: 'text-orange-100' };
    case 'bookmark':
      return { Icon: Bookmark, bg: 'bg-gradient-to-br from-pink-500/40 to-pink-900/60', icon: 'text-pink-100' };
    case 'note':
      return { Icon: StickyNote, bg: 'bg-gradient-to-br from-indigo-500/40 to-slate-900/70', icon: 'text-indigo-50' };
    case 'canvas':
      return { Icon: PenLine, bg: 'bg-gradient-to-br from-cyan-500/40 to-cyan-900/60', icon: 'text-cyan-50' };
    case 'document':
    default:
      return { Icon: FileText, bg: 'bg-gradient-to-br from-sky-500/40 to-slate-900/70', icon: 'text-sky-100' };
  }
};

const sanitizeSnippet = (raw?: string | null): string => {
  if (!raw) return '';
  // Strip HTML tags + collapse whitespace
  const text = raw
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
  return text.slice(0, 160);
};
