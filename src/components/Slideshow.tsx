import { useEffect, useState, useCallback, useRef } from "react";
import { FileItem } from "./FileCard";
import { Button } from "@/components/ui/button";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  FileText,
  Image as ImageIcon,
  Video,
  Music,
  Bookmark,
  ExternalLink,
  Headphones,
  HeadphoneOff,
  Check,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { legacyPayloadToHtml } from "@/lib/legacyNote";
import { NoteCanvas } from "@/components/notes/NoteCanvas";
import { AssetEditor } from "@/components/asset/AssetEditor";
import { useContent } from "@/hooks/useContent";
import { useNavigate } from "react-router-dom";

interface SlideshowProps {
  files: FileItem[];
  startIndex?: number;
  open: boolean;
  onClose: () => void;
  intervalMs?: number;
  getPreviewUrl?: (fileId: string) => Promise<string | null>;
}

const fallbackIcon = (type: FileItem["type"]) => {
  switch (type) {
    case "image": return ImageIcon;
    case "video": return Video;
    case "audio": return Music;
    case "bookmark": return Bookmark;
    default: return FileText;
  }
};

const isPdf = (file: FileItem) =>
  file.type === "document" && /\.pdf$/i.test(file.name);

export const Slideshow = ({
  files,
  startIndex = 0,
  open,
  onClose,
  intervalMs = 4000,
  getPreviewUrl,
}: SlideshowProps) => {
  const [index, setIndex] = useState(startIndex);
  const [playing, setPlaying] = useState(true);
  const [listenMode, setListenMode] = useState(false); // when true, audio/video autoplays
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [noteHtml, setNoteHtml] = useState<string>("");
  const [canvasPayload, setCanvasPayload] = useState<any>(null);
  const [editing, setEditing] = useState(false);
  const [draftHtml, setDraftHtml] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedRef = useRef<string>("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { updateContent } = useContent();
  const navigate = useNavigate();

  useEffect(() => {
    if (open) setIndex(startIndex);
  }, [open, startIndex]);

  const next = useCallback(() => {
    setIndex((i) => (files.length ? (i + 1) % files.length : 0));
  }, [files.length]);

  const prev = useCallback(() => {
    setIndex((i) => (files.length ? (i - 1 + files.length) % files.length : 0));
  }, [files.length]);

  // Persist the in-progress note edits. Tracked outside React state so the
  // debounce + flush functions are stable.
  const currentId = files[index]?.id;
  const persist = useCallback(
    async (html: string, id: string) => {
      if (html === savedRef.current) return;
      setSaving(true);
      const ok = await updateContent(id, { body: html });
      setSaving(false);
      if (ok) {
        savedRef.current = html;
        setSavedAt(new Date());
      }
    },
    [updateContent]
  );

  const flushSave = useCallback(async () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    if (editing && currentId) {
      await persist(draftHtml, currentId);
    }
  }, [editing, currentId, draftHtml, persist]);

  const exitEditing = useCallback(async () => {
    await flushSave();
    setEditing(false);
  }, [flushSave]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (editing) {
        // While editing, only Escape is handled (to exit edit mode).
        // Arrow keys / spacebar stay with the editor for normal typing.
        if (e.key === "Escape") {
          e.preventDefault();
          void exitEditing();
        }
        return;
      }
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === " ") { e.preventDefault(); setPlaying((p) => !p); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, next, prev, onClose, editing, exitEditing]);

  const current = files[index];
  const needsSignedUrl =
    !!current &&
    (current.type === "video" ||
      current.type === "audio" ||
      isPdf(current));

  // Fetch signed URL for current media file (video/audio/pdf)
  useEffect(() => {
    if (!open || !current) return;
    let cancelled = false;

    if (current.type === "image" && current.thumbnail) {
      setMediaUrl(current.thumbnail);
      setMediaLoading(false);
      return;
    }

    if (!needsSignedUrl || !getPreviewUrl) {
      setMediaUrl(null);
      setMediaLoading(false);
      return;
    }

    setMediaLoading(true);
    setMediaUrl(null);
    getPreviewUrl(current.id).then((url) => {
      if (!cancelled) {
        setMediaUrl(url);
        setMediaLoading(false);
      }
    });

    return () => { cancelled = true; };
  }, [open, current, needsSignedUrl, getPreviewUrl]);

  // Load note body / canvas payload for inline rendering in slideshow
  useEffect(() => {
    if (!open || !current) return;
    if (current.type !== "note" && current.type !== "canvas") {
      setNoteHtml("");
      setCanvasPayload(null);
      return;
    }
    let cancelled = false;
    setNoteHtml("");
    setCanvasPayload(null);
    (async () => {
      const { data: row } = await supabase
        .from("files")
        .select("id, body, storage_path")
        .eq("id", current.id)
        .maybeSingle();
      if (cancelled || !row) return;
      if (current.type === "canvas") {
        if (row.storage_path) {
          try {
            const { data: signed } = await supabase.storage
              .from("files")
              .createSignedUrl(row.storage_path, 3600);
            if (signed?.signedUrl) {
              const res = await fetch(signed.signedUrl);
              const json = await res.json();
              if (!cancelled) setCanvasPayload(json);
            }
          } catch {
            if (!cancelled) setCanvasPayload({});
          }
        } else {
          setCanvasPayload({});
        }
      } else {
        let html = (row as any).body ?? "";
        if (!html || !String(html).trim()) {
          html = "";
        }
        if (!cancelled) setNoteHtml(html || "");
      }
    })();
    return () => { cancelled = true; };
  }, [open, current]);

  // Auto-advance: pause for video/audio so playback isn't interrupted (only matters when listenMode plays them)
  useEffect(() => {
    if (!open || !playing || files.length < 2) return;
    if (editing) return; // don't advance while user is typing
    if (listenMode && current && (current.type === "video" || current.type === "audio")) return;
    const id = setInterval(next, intervalMs);
    return () => clearInterval(id);
  }, [open, playing, next, intervalMs, files.length, current, listenMode, editing]);

  // Reset edit state on slide change or close: flush any pending save first.
  useEffect(() => {
    return () => {
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
      if (editing && currentId) {
        // Fire-and-forget — component is unmounting this slide.
        void persist(draftHtml, currentId);
      }
      setEditing(false);
      setSavedAt(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, open]);

  // Debounced autosave while editing.
  useEffect(() => {
    if (!editing || !currentId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void persist(draftHtml, currentId);
    }, 800);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [draftHtml, editing, currentId, persist]);

  // Stop any playing media when slide changes or slideshow closes
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      videoRef.current?.pause();
    };
  }, [index, open]);

  if (!open || files.length === 0 || !current) return null;

  const Icon = fallbackIcon(current.type);

  const renderStage = () => {
    if (current.type === "bookmark") {
      return (
        <div className="glass-card p-8 flex flex-col items-center gap-6 max-w-3xl w-full">
          {current.thumbnail ? (
            <img
              src={current.thumbnail}
              alt={current.name}
              className="w-full max-h-[55vh] object-contain rounded-lg shadow-xl bg-muted"
              loading="lazy"
            />
          ) : (
            <Bookmark className="w-24 h-24 text-primary" />
          )}
          <div className="text-center space-y-2">
            <h3 className="text-xl font-semibold">{current.name}</h3>
            {current.url && (
              <p className="text-sm text-muted-foreground break-all">{current.url}</p>
            )}
          </div>
          {current.url && (
            <Button
              size="lg"
              onClick={() => window.open(current.url, "_blank", "noopener,noreferrer")}
            >
              <ExternalLink className="w-4 h-4 mr-2" />
              Open link
            </Button>
          )}
        </div>
      );
    }

    if (current.type === "image" && current.thumbnail) {
      return (
        <img
          src={current.thumbnail}
          alt={current.name}
          className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl"
        />
      );
    }

    // For media types, show spinner only when we have nothing to display yet
    if (mediaLoading && !mediaUrl) {
      return (
        <div className="glass-card p-16 flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
          <p className="text-muted-foreground">Loading preview…</p>
        </div>
      );
    }

    if (current.type === "video" && mediaUrl) {
      return (
        <video
          ref={videoRef}
          src={mediaUrl}
          controls
          autoPlay={listenMode}
          className="max-w-full max-h-[80vh] rounded-lg shadow-2xl bg-black"
        />
      );
    }

    if (current.type === "audio" && mediaUrl) {
      return (
        <div className="glass-card p-12 flex flex-col items-center gap-6 min-w-[320px]">
          <Music className="w-24 h-24 text-primary" />
          <p className="font-medium text-center">{current.name}</p>
          <audio
            ref={audioRef}
            src={mediaUrl}
            controls
            autoPlay={listenMode}
            className="w-full"
          />
          {!listenMode && (
            <p className="text-xs text-muted-foreground">
              Autoplay is off — press play to listen, or enable Listen mode above.
            </p>
          )}
        </div>
      );
    }

    if (isPdf(current) && mediaUrl) {
      return (
        <iframe
          src={mediaUrl}
          title={current.name}
          className="w-[85vw] h-[80vh] rounded-lg shadow-2xl bg-white"
        />
      );
    }

    if (current.type === "note") {
      const startEdit = () => {
        savedRef.current = noteHtml;
        setDraftHtml(noteHtml);
        setSavedAt(null);
        setEditing(true);
      };
      return (
        <div className="glass-card w-[85vw] max-w-3xl h-[80vh] overflow-auto p-8 bg-background/80">
          <h3 className="text-2xl font-semibold mb-4">{current.name}</h3>
          {editing ? (
            <AssetEditor
              value={draftHtml}
              onChange={setDraftHtml}
              autoFocus
            />
          ) : noteHtml && noteHtml.trim() ? (
            <article
              className="asset-rendered prose prose-invert max-w-none"
              onDoubleClick={startEdit}
              title="Double-click to edit"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(noteHtml) }}
            />
          ) : (
            <div
              onDoubleClick={startEdit}
              className="flex flex-col items-start gap-3"
            >
              <p className="text-muted-foreground italic">This note is empty.</p>
              <Button size="sm" variant="outline" onClick={startEdit}>
                Start writing
              </Button>
            </div>
          )}
        </div>
      );
    }

    if (current.type === "canvas") {
      const goEdit = () => {
        onClose();
        navigate(`/c/${current.slug || current.id}?edit=1`);
      };
      return (
        <div className="glass-card relative w-[85vw] h-[80vh] overflow-hidden bg-background/80">
          <div className="pointer-events-none h-full">
            <NoteCanvas value={canvasPayload ?? {}} onChange={() => {}} />
          </div>
          <div
            className="absolute inset-0 cursor-pointer"
            onDoubleClick={goEdit}
            title="Double-click to edit"
          />
        </div>
      );
    }

    // Friendly fallback for anything truly unrenderable
    return (
      <div className="glass-card p-12 flex flex-col items-center gap-5 max-w-md text-center">
        <Icon className="w-24 h-24 text-primary" />
        <div className="space-y-1">
          <h3 className="text-lg font-semibold">{current.name}</h3>
          <p className="text-sm text-muted-foreground">
            Tap below to open this one in full.
          </p>
        </div>
        {mediaUrl && (
          <Button
            size="lg"
            onClick={() => window.open(mediaUrl, "_blank", "noopener,noreferrer")}
          >
            <ExternalLink className="w-4 h-4 mr-2" /> Open
          </Button>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-md flex flex-col">
      {/* Top bar */}
      <div className="flex items-center justify-between p-4 border-b border-glass-border/50 gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-base sm:text-lg font-semibold truncate">{current.name}</h2>
          <p className="text-xs text-muted-foreground">
            {index + 1} of {files.length} • {current.size}
          </p>
        </div>
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {editing && (
            <>
              <span
                className="hidden sm:inline-flex items-center gap-1.5 text-xs text-muted-foreground px-2"
                aria-live="polite"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                )}
                {saving ? "Saving…" : savedAt ? "Saved" : "Autosave on"}
              </span>
              <Button
                size="sm"
                onClick={() => void exitEditing()}
                className="gap-1.5"
                disabled={saving}
              >
                <Check className="w-3.5 h-3.5" /> Done
              </Button>
            </>
          )}
          <Button
            variant={listenMode ? "default" : "ghost"}
            size="sm"
            onClick={() => setListenMode((l) => !l)}
            title={listenMode ? "Listen mode on — audio/video will autoplay" : "Listen mode off — autoplay disabled"}
            className="gap-1.5"
          >
            {listenMode ? <Headphones className="w-4 h-4" /> : <HeadphoneOff className="w-4 h-4" />}
            <span className="hidden sm:inline text-xs">{listenMode ? "Listen on" : "Listen off"}</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setPlaying((p) => !p)} title={playing ? "Pause slideshow" : "Play slideshow"}>
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </Button>
          <Button variant="ghost" size="sm" onClick={async () => { await flushSave(); onClose(); }} title="Close">
            <X className="w-5 h-5" />
          </Button>
        </div>
      </div>

      {/* Stage */}
      <div className="flex-1 relative flex items-center justify-center overflow-hidden p-4">
        <Button
          variant="ghost"
          size="lg"
          className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-10 bg-background/40 backdrop-blur"
          onClick={prev}
        >
          <ChevronLeft className="w-6 h-6" />
        </Button>

        <div className="max-w-[90vw] max-h-[80vh] flex items-center justify-center">
          {renderStage()}
        </div>

        <Button
          variant="ghost"
          size="lg"
          className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-10 bg-background/40 backdrop-blur"
          onClick={next}
        >
          <ChevronRight className="w-6 h-6" />
        </Button>
      </div>

      {/* Dots */}
      <div className="flex items-center justify-center gap-1.5 p-4">
        {files.slice(0, 30).map((_, i) => (
          <button
            key={i}
            onClick={() => setIndex(i)}
            className={cn(
              "w-2 h-2 rounded-full transition-all",
              i === index ? "bg-primary w-6" : "bg-muted-foreground/40 hover:bg-muted-foreground"
            )}
            aria-label={`Go to slide ${i + 1}`}
          />
        ))}
        {files.length > 30 && (
          <span className="text-xs text-muted-foreground ml-2">+{files.length - 30}</span>
        )}
      </div>
    </div>
  );
};
