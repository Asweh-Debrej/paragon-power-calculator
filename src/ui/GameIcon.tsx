import { useState, type ReactNode } from 'react';

/**
 * Authentic game artwork with an accessible text fallback when the file is missing or fails to load.
 * Pass `alt=""` when the name is shown next to the icon. The fallback is a quiet filled tile, never
 * a dashed placeholder, and keeps the icon's footprint so layout does not move.
 */
export function GameIcon({
  src,
  alt,
  size,
  fallback,
}: {
  src: string | null;
  alt: string;
  size: number;
  fallback: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span
        className="gicon gicon--fallback"
        style={{ width: size, height: size }}
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
      >
        {fallback}
      </span>
    );
  }
  return (
    <img
      className="gicon"
      src={src}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      draggable={false}
    />
  );
}
