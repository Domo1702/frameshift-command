import { useState } from 'react';
export function LocationArtwork({
  src,
  className = '',
  fallback = '/art/command-orbit.png',
}: {
  src?: string;
  className?: string;
  fallback?: string | null;
}) {
  return <Artwork key={`${src}:${fallback}`} src={src} className={className} fallback={fallback} />;
}
function Artwork({
  src,
  className,
  fallback,
}: {
  src?: string;
  className: string;
  fallback: string | null;
}) {
  const [failed, setFailed] = useState(false),
    [fallbackFailed, setFallbackFailed] = useState(false);
  if (fallbackFailed || ((!src || failed) && !fallback))
    return <span className={`location-artwork-neutral ${className}`} aria-hidden="true" />;
  return (
    <img
      className={`location-artwork ${className}`}
      src={(failed || !src ? fallback : src) ?? undefined}
      alt=""
      aria-hidden="true"
      decoding="async"
      onError={() => (failed || !src ? setFallbackFailed(true) : setFailed(true))}
    />
  );
}
