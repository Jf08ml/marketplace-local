import type { Image } from '@marketplace/contracts';

/** Fotos en una fila que se desliza, sin JavaScript. La primera se pide con prioridad (RNF-02). */
export function Gallery({ images, title }: { images: Image[]; title: string }) {
  if (!images.length) return null;
  const many = images.length > 1;
  return (
    <div
      role="group"
      aria-label={many ? `Fotos: ${images.length}. Desliza para verlas.` : 'Foto'}
      tabIndex={many ? 0 : undefined}
      className="flex snap-x snap-mandatory gap-2 overflow-x-auto rounded-card"
    >
      {images.map((image, index) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={image.small}
          src={image.medium}
          srcSet={`${image.medium} 800w, ${image.large} 1600w`}
          sizes="(min-width: 48rem) 46rem, 100vw"
          alt={many ? `${title}, foto ${index + 1} de ${images.length}` : title}
          loading={index ? 'lazy' : 'eager'}
          fetchPriority={index ? undefined : 'high'}
          className={`aspect-[4/3] shrink-0 snap-center rounded-card border border-line bg-white object-contain ${many ? 'w-[92%]' : 'w-full'}`}
        />
      ))}
    </div>
  );
}
