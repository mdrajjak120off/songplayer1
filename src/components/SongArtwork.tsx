import { useState } from 'react';
import { Music2 } from 'lucide-react';

interface SongArtworkProps {
  src: string;
  alt: string;
  className?: string;
  iconSize?: number;
}

export function SongArtwork({ src, alt, className = '', iconSize = 22 }: SongArtworkProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-[#1f242c] via-[#171920] to-[#111318] text-zinc-500 ${className}`}
        aria-hidden="true"
      >
        <Music2 size={iconSize} strokeWidth={1.6} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-cover bg-[#171920] ${className}`}
    />
  );
}
