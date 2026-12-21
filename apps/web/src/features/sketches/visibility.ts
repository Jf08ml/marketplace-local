import { notFound } from 'next/navigation';

/** Se lee en cada petición: no depende de cómo se compiló la web. */
export function sketchesHidden(): boolean {
  return process.env.HIDE_SKETCHES === 'true';
}

/** Segunda barrera dentro de cada página, por si una petición no pasara por el proxy. */
export function assertSketchesVisible(): void {
  if (sketchesHidden()) notFound();
}
