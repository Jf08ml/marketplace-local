import type { LegalInfo } from '@marketplace/contracts';
import { Fact } from '@/components/ui/fact';
import { DOCUMENT_LABELS } from './labels';

export function LegalInfoList({ legal }: { legal: LegalInfo }) {
  const { name, department } = legal.notificationCity;
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <Fact label="Nombre o razón social">{legal.legalName}</Fact>
      <Fact label={DOCUMENT_LABELS[legal.documentType]}>{legal.documentNumber}</Fact>
      <Fact label="Dirección de notificaciones">{legal.notificationAddress}</Fact>
      <Fact label="Ciudad">{`${name}, ${department}`}</Fact>
      <Fact label="Teléfono">{legal.phone}</Fact>
    </dl>
  );
}
