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
} from "lucide-react";
import { cn } from "@/lib/utils";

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
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (open) setIndex(startIndex);
  }, [open, startIndex]);

  const next = useCallback(() => {
    setIndex((i) => (files.length ? (i + 1) % files.length : 0));
  }, [files.length]);

  const prev = useCallback(() => {
    setIndex((i) => (files.length ? (i - 1 + files.length) % files.length : 0));
  }, [files.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === " ") { e.preventDefault(); setPlaying((p) => !p); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, next, prev, onClose]);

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

  // Auto-advance: pause for video/audio so playback isn't interrupted
  useEffect(() => {
    if (!open || !playing || files.length < 2) return;
    if (current && (current.type === "video" || current.type === "audio")) return;
    const id = setInterval(next, intervalMs);
    return () => clearInterval(id);
  }, [open, playing, next, intervalMs, files.length, current]);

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
        <div
          className="glass-card p-8 flex flex-col items-center gap-6 animate-fade-in max-w-3xl w-full"
          key={current.id}
        >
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
          className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl animate-fade-in"
          key={current.id}
        />
      );
    }

    if (mediaLoading) {
      return (
        <div className="glass-card p-16 flex flex-col items-center gap-4 animate-fade-in">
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
          autoPlay
          className="max-w-full max-h-[80vh] rounded-lg shadow-2xl bg-black animate-fade-in"
          key={current.id}
        />
      );
    }

    if (current.type === "audio" && mediaUrl) {
      return (
        <div
          className="glass-card p-12 flex flex-col items-center gap-6 animate-fade-in min-w-[320px]"
          key={current.id}
        >
          <Music className="w-24 h-24 text-primary" />
          <p className="font-medium text-center">{current.name}</p>
          <audio
            ref={audioRef}
            src={mediaUrl}
            controls
            autoPlay
            className="w-full"
          />
        </div>
      );
    }

    if (isPdf(current) && mediaUrl) {
      return (
        <iframe
          src={mediaUrl}
          title={current.name}
          className="w-[85vw] h-[80vh] rounded-lg shadow-2xl bg-white animate-fade-in"
          key={current.id}
        />
      );
    }

    return (
      <div className="glass-card p-16 flex flex-col items-center gap-4 animate-fade-in" key={current.id}>
        <Icon className="w-32 h-32 text-primary" />
        <p className="text-muted-foreground">Preview not available for this file type</p>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-md flex flex-col animate-fade-in">
      {/* Top bar */}
      <div className="flex items-center justify-between p-4 border-b border-glass-border/50">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold truncate">{current.name}</h2>
          <p className="text-xs text-muted-foreground">
            {index + 1} of {files.length} • {current.size}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setPlaying((p) => !p)}>
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>
      </div>

      {/* Stage */}
      <div className="flex-1 relative flex items-center justify-center overflow-hidden p-4">
        <Button
          variant="ghost"
          size="lg"
          className="absolute left-4 top-1/2 -translate-y-1/2 z-10 bg-background/40 backdrop-blur"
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
          className="absolute right-4 top-1/2 -translate-y-1/2 z-10 bg-background/40 backdrop-blur"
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
