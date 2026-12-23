'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type {
  BusinessSummary,
  Category,
  Listing,
  ProductOffer,
  ServiceOffer,
  ServiceType,
} from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { SelectField, TextArea, TextField } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useSave } from '@/lib/use-save';
import {
  AVAILABILITY_LABELS,
  PRICE_TYPE_LABELS,
  PRICING_MODEL_LABELS,
  TYPE_LABELS,
  UNIT_LABELS,
} from './labels';
import { formatPesos, parsePrice } from './price';

const PRICE_ERROR = 'Escribe el valor en pesos, sin centavos. Por ejemplo: 85.000.';

function Options({ labels }: { labels: Record<string, string> }) {
  return Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}

/** Crea la publicación como borrador o, si recibe una, la edita. */
export function ListingForm({
  orgId,
  businesses,
  categories,
  serviceTypes,
  listing,
}: {
  orgId: string;
  businesses: BusinessSummary[];
  categories: Category[];
  serviceTypes: ServiceType[];
  listing?: Listing;
}) {
  const router = useRouter();
  const { busy, message, save, rejected } = useSave();
  const productOffer = listing?.type === 'PRODUCT' ? listing.offer : undefined;
  const serviceOffer = listing?.type === 'SERVICE' ? listing.offer : undefined;
  const [type, setType] = useState<Listing['type']>(listing?.type ?? 'PRODUCT');
  const [priceType, setPriceType] = useState<ProductOffer['priceType']>(
    productOffer?.priceType ?? 'FIXED',
  );
  const [pricingModel, setPricingModel] = useState<ServiceOffer['pricingModel']>(
    serviceOffer?.pricingModel ?? 'QUOTE',
  );
  const [badPrice, setBadPrice] = useState<'price' | 'visit' | null>(null);
  const base = `/panel/${orgId}/publicaciones`;
  const hasPrice = type === 'PRODUCT' ? priceType !== 'ON_REQUEST' : pricingModel !== 'QUOTE';
  const amount = listing?.offer.priceAmount;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? '').trim() || null;
    const priceAmount = hasPrice ? parsePrice(text('priceAmount') ?? '') : null;
    if (hasPrice && !priceAmount) return setBadPrice('price');
    const visit = type === 'SERVICE' ? text('visitFeeAmount') : null;
    const visitFeeAmount = visit === null ? null : parsePrice(visit);
    if (visit !== null && visitFeeAmount === null) return setBadPrice('visit');
    setBadPrice(null);

    const content = {
      type,
      title: text('title') ?? '',
      description: text('description'),
      externalRef: text('externalRef'),
    };
    const body =
      type === 'PRODUCT'
        ? {
            ...content,
            brand: text('brand'),
            modelReference: text('modelReference'),
            categoryId: text('categoryId') ?? '',
            offer: {
              priceType,
              priceAmount,
              unit: text('unit'),
              availability: text('availability'),
            },
          }
        : {
            ...content,
            offer: {
              serviceTypeId: text('serviceTypeId') ?? '',
              pricingModel,
              priceAmount,
              visitFeeAmount,
            },
          };
    const path = `v1/orgs/${orgId}/listings`;
    void save(
      listing
        ? api<Listing>(`${path}/${listing.id}`, body, 'PUT')
        : api<Listing>(path, { ...body, businessId: text('businessId') ?? businesses[0]?.id }),
      ({ id }) => router.push(`${base}/${id}`),
    );
  }

  const name = (id: string) => categories.find((category) => category.id === id)?.name ?? 'Otros';
  const productGroups = categories
    .filter((category) => !category.parentId)
    .map((parent) => ({
      parent,
      options: [parent, ...categories.filter(({ parentId }) => parentId === parent.id)].filter(
        ({ allowedListingTypes }) => allowedListingTypes.includes('PRODUCT'),
      ),
    }))
    .filter(({ options }) => options.length > 0);
  const serviceGroups = [...new Set(serviceTypes.map(({ categoryId }) => categoryId))];
  // Una categoría o un servicio retirados ya no están en la lista: hay que elegir otro.
  const known = <T extends { id: string }>(items: T[], id?: string) =>
    items.some((item) => item.id === id) ? id : '';

  return (
    <form onSubmit={submit} noValidate className="grid max-w-xl gap-5">
      {!listing && businesses.length > 1 && (
        <SelectField label="Negocio" name="businessId" defaultValue={businesses[0]?.id}>
          <Options labels={Object.fromEntries(businesses.map((item) => [item.id, item.name]))} />
        </SelectField>
      )}
      {!listing && (
        <SelectField
          label="¿Qué vas a publicar?"
          value={type}
          hint="No se puede cambiar después."
          onChange={(event) => setType(event.target.value as Listing['type'])}
        >
          <Options labels={TYPE_LABELS} />
        </SelectField>
      )}
      <TextField
        label="Título"
        name="title"
        required
        maxLength={140}
        defaultValue={listing?.title}
        hint={
          type === 'PRODUCT'
            ? 'Como lo buscaría un cliente. Por ejemplo: Aspa para ventilador de 18 pulgadas.'
            : 'Como lo buscaría un cliente. Por ejemplo: Destape de cañerías a domicilio.'
        }
        error={rejected('title') ? 'Escribe un título de entre 5 y 140 caracteres.' : undefined}
      />

      {type === 'PRODUCT' ? (
        <>
          <SelectField
            key="category"
            label="Categoría"
            name="categoryId"
            defaultValue={listing?.type === 'PRODUCT' ? known(categories, listing.categoryId) : ''}
            error={rejected('categoryId') ? 'Elige una categoría.' : undefined}
          >
            <option value="" disabled>
              Elige una
            </option>
            {productGroups.map(({ parent, options }) => (
              <optgroup key={parent.id} label={parent.name}>
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.id === parent.id ? `${option.name} (en general)` : option.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </SelectField>
          <SelectField
            key="price-type"
            label="Precio"
            value={priceType}
            onChange={(event) => setPriceType(event.target.value as ProductOffer['priceType'])}
          >
            <Options labels={PRICE_TYPE_LABELS} />
          </SelectField>
        </>
      ) : (
        <>
          <SelectField
            key="service"
            label="Servicio"
            name="serviceTypeId"
            defaultValue={known(serviceTypes, serviceOffer?.serviceTypeId)}
            hint="Define la categoría donde aparecerá."
            error={rejected('offer.serviceTypeId') ? 'Elige un servicio.' : undefined}
          >
            <option value="" disabled>
              Elige uno
            </option>
            {serviceGroups.map((group) => (
              <optgroup key={group} label={name(group)}>
                {serviceTypes
                  .filter(({ categoryId }) => categoryId === group)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </SelectField>
          <SelectField
            key="pricing"
            label="Precio"
            value={pricingModel}
            onChange={(event) =>
              setPricingModel(event.target.value as ServiceOffer['pricingModel'])
            }
          >
            <Options labels={PRICING_MODEL_LABELS} />
          </SelectField>
        </>
      )}
      {hasPrice && (
        <TextField
          label="Valor en pesos"
          name="priceAmount"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={amount ? formatPesos(amount) : ''}
          error={badPrice === 'price' || rejected('offer.priceAmount') ? PRICE_ERROR : undefined}
        />
      )}

      {type === 'PRODUCT' ? (
        <>
          <SelectField label="Se vende por" name="unit" defaultValue={productOffer?.unit ?? 'UNIT'}>
            <Options labels={UNIT_LABELS} />
          </SelectField>
          <SelectField
            label="Disponibilidad"
            name="availability"
            defaultValue={productOffer?.availability ?? 'IN_STOCK'}
            hint="General de todo el negocio. No indica en qué sede está."
          >
            <Options labels={AVAILABILITY_LABELS} />
          </SelectField>
          <TextField
            label="Marca (opcional)"
            name="brand"
            maxLength={80}
            defaultValue={(listing?.type === 'PRODUCT' && listing.brand) || ''}
          />
          <TextField
            label="Referencia o modelo (opcional)"
            name="modelReference"
            maxLength={80}
            defaultValue={(listing?.type === 'PRODUCT' && listing.modelReference) || ''}
          />
        </>
      ) : (
        <TextField
          label="Valor de la visita (opcional)"
          name="visitFeeAmount"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={
            serviceOffer?.visitFeeAmount == null ? '' : formatPesos(serviceOffer.visitFeeAmount)
          }
          hint="Escribe 0 si la visita es gratis."
          error={badPrice === 'visit' || rejected('offer.visitFeeAmount') ? PRICE_ERROR : undefined}
        />
      )}
      <TextArea
        label="Descripción (opcional)"
        name="description"
        rows={6}
        maxLength={5000}
        defaultValue={listing?.description ?? ''}
        hint="Es pública. Si pones enlaces, la revisaremos antes de mostrarla."
        error={rejected('description') ? 'Máximo 5.000 caracteres.' : undefined}
      />
      <TextField
        label="Código interno (opcional)"
        name="externalRef"
        maxLength={60}
        autoComplete="off"
        defaultValue={listing?.externalRef ?? ''}
        hint="El que usas en tu inventario. No se repite dentro del negocio."
      />
      {message && <Alert tone="error">{message}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Guardando…' : listing ? 'Guardar cambios' : 'Guardar borrador'}
        </Button>
        <ButtonLink href={listing ? `${base}/${listing.id}` : base} size="lg" variant="ghost">
          Cancelar
        </ButtonLink>
      </div>
    </form>
  );
}
