import { cn } from '@/lib/utils';
import { Music, VolumeX } from 'lucide-react';
import type { OrnamentKey } from '@/lib/catalog/theme';
import { useRenderer } from './context';

export function MusicButton() {
  const { music } = useRenderer();
  if (!music.available) return null;
  return (
    <button
      type="button"
      className={cn('inv-music-btn', music.playing && 'is-playing')}
      aria-pressed={music.playing}
      aria-label={music.playing ? 'Mute background music' : 'Play background music'}
      onClick={music.toggle}
    >
      {music.playing ? <Music aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
    </button>
  );
}

type ParticleKind = 'petal' | 'confetti' | 'leaf' | 'glint';

function particleKind(o: OrnamentKey): ParticleKind {
  switch (o) {
    case 'crown':
    case 'floral':
    case 'clouds':
    case 'twine':
      return 'petal';
    case 'confetti':
    case 'stars':
      return 'confetti';
    case 'leaf':
    case 'monstera':
      return 'leaf';
    default:
      return 'glint';
  }
}

/** Deterministic pseudo-random sequence (keeps render pure). */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Falling petals / confetti / leaves / glints (lively animation only). */
export function Particles({ ornament, count = 16 }: { ornament: OrnamentKey; count?: number }) {
  const kind = particleKind(ornament);
  const rnd = seeded(count * 97 + kind.length);
  return (
    <div className={`inv-particles inv-particles--${kind}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const s = 0.6 + rnd() * 0.8;
        return (
          <i
            key={i}
            className={cn('inv-particle', rnd() > 0.7 && 'inv-particle--alt')}
            style={{
              left: `${(rnd() * 100).toFixed(2)}%`,
              animationDuration: `${(9 + rnd() * 10).toFixed(2)}s`,
              animationDelay: `${(-rnd() * 18).toFixed(2)}s`,
              ['--drift' as string]: `${Math.round(rnd() * 160 - 80)}px`,
              ['--s' as string]: s.toFixed(2),
            }}
          />
        );
      })}
    </div>
  );
}
