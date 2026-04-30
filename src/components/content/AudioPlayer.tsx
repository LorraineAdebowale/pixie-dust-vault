import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Music } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';

interface AudioPlayerProps {
  src: string;
  title: string;
  className?: string;
}

const fmt = (s: number) => {
  if (!isFinite(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
};

/**
 * Sleek audio player for the universal /c/:slug viewer.
 * Renders a centered card with play/pause, an interactive progress bar,
 * volume control, and a decorative pseudo-waveform.
 */
export const AudioPlayer = ({ src, title, className }: AudioPlayerProps) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const onTime = () => setCurrent(a.currentTime);
    const onMeta = () => setDuration(a.duration || 0);
    const onEnd = () => setPlaying(false);
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('loadedmetadata', onMeta);
    a.addEventListener('ended', onEnd);
    return () => {
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('loadedmetadata', onMeta);
      a.removeEventListener('ended', onEnd);
    };
  }, []);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = muted ? 0 : volume;
  }, [volume, muted]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      a.play();
      setPlaying(true);
    } else {
      a.pause();
      setPlaying(false);
    }
  };

  const seek = (val: number[]) => {
    const a = audioRef.current;
    if (!a || !duration) return;
    a.currentTime = (val[0] / 100) * duration;
  };

  const progress = duration ? (current / duration) * 100 : 0;

  // Decorative waveform bars
  const bars = Array.from({ length: 48 }, (_, i) => {
    // Pseudo-random heights, deterministic based on index
    const h = 30 + Math.abs(Math.sin(i * 1.7) * 70);
    return h;
  });

  return (
    <div
      className={cn(
        'relative mx-auto max-w-2xl rounded-3xl border border-border/40 bg-gradient-to-br from-card via-card to-muted/40 shadow-xl p-8 sm:p-10',
        className
      )}
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
          <Music className="w-7 h-7 text-primary" />
        </div>
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wider text-muted-foreground mb-0.5">
            Audio
          </p>
          <h2 className="text-lg font-semibold truncate">{title}</h2>
        </div>
      </div>

      {/* Waveform */}
      <div
        className="flex items-end gap-[3px] h-16 mb-4 cursor-pointer select-none"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const pct = ((e.clientX - rect.left) / rect.width) * 100;
          seek([Math.max(0, Math.min(100, pct))]);
        }}
      >
        {bars.map((h, i) => {
          const barPct = (i / bars.length) * 100;
          const active = barPct <= progress;
          return (
            <div
              key={i}
              className={cn(
                'flex-1 rounded-full transition-colors',
                active ? 'bg-primary' : 'bg-muted-foreground/25'
              )}
              style={{ height: `${h}%` }}
            />
          );
        })}
      </div>

      {/* Progress bar */}
      <div className="mb-4">
        <Slider
          value={[progress]}
          max={100}
          step={0.1}
          onValueChange={seek}
          className="cursor-pointer"
        />
        <div className="flex justify-between text-xs text-muted-foreground mt-1.5 font-mono">
          <span>{fmt(current)}</span>
          <span>{fmt(duration)}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-3">
        <Button
          size="icon"
          onClick={toggle}
          className="w-12 h-12 rounded-full shadow-md"
        >
          {playing ? (
            <Pause className="w-5 h-5" />
          ) : (
            <Play className="w-5 h-5 ml-0.5" />
          )}
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMuted((m) => !m)}
          className="rounded-full"
        >
          {muted || volume === 0 ? (
            <VolumeX className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </Button>

        <div className="flex-1 max-w-[180px]">
          <Slider
            value={[muted ? 0 : volume * 100]}
            max={100}
            step={1}
            onValueChange={(v) => {
              setVolume(v[0] / 100);
              if (v[0] > 0) setMuted(false);
            }}
          />
        </div>
      </div>
    </div>
  );
};
