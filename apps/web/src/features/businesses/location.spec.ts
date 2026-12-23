import { describe, expect, it } from 'vitest';
import { toDraft, toLocation, type LocationDraft } from './location';

const draft: LocationDraft = {
  visibility: 'PUBLIC',
  cityId: 'c1',
  neighborhoodId: 'n1',
  address: ' Calle inventada 1 ',
  addressNotes: '',
  position: { latitude: 2.9, longitude: -75.2 },
};

describe('ubicación que se envía', () => {
  it('pública: completa', () => {
    expect(toLocation(draft)).toEqual({
      ...draft,
      address: 'Calle inventada 1',
      addressNotes: null,
    });
  });

  it('aproximada: solo el barrio', () => {
    expect(toLocation({ ...draft, visibility: 'APPROXIMATE' })).toEqual({
      visibility: 'APPROXIMATE',
      cityId: 'c1',
      neighborhoodId: 'n1',
      address: null,
      addressNotes: null,
      position: null,
    });
  });

  it('oculta: solo la ciudad', () => {
    expect(toLocation({ ...draft, visibility: 'HIDDEN' })).toEqual({
      visibility: 'HIDDEN',
      cityId: 'c1',
      neighborhoodId: null,
      address: null,
      addressNotes: null,
      position: null,
    });
  });

  it('usa los valores iniciales cuando no hay ubicación', () => {
    expect(toDraft(null, { visibility: 'HIDDEN', cityId: 'c1' })).toMatchObject({
      visibility: 'HIDDEN',
      cityId: 'c1',
      position: null,
    });
  });
});
