import { describe, expect, it } from 'vitest';
import { describeFailure } from './job-failure.js';
import { JobError } from './job-registry.js';

describe('describeFailure', () => {
  it('conserva un error previsto', () => {
    expect(describeFailure(new JobError('BAD_FILE', 'Archivo dañado.', true))).toEqual({
      code: 'BAD_FILE',
      message: 'Archivo dañado.',
      permanent: true,
    });
  });

  it('de un error imprevisto guarda el código, nunca el mensaje', () => {
    const database = new Error('consulta', {
      cause: { code: '23505', detail: 'Key (email)=(ana@example.test) already exists.' },
    });
    expect(describeFailure(database)).toEqual({ code: '23505', message: null, permanent: false });
    const system = Object.assign(new Error('ana@example.test'), { code: 'ECONNRESET' });
    expect(describeFailure(system).code).toBe('ECONNRESET');
    expect(describeFailure(new TypeError('x')).code).toBe('TypeError');
  });

  it.each([null, undefined, 'texto', { code: 'ana@example.test' }])('tolera %j', (error) => {
    expect(describeFailure(error)).toEqual({ code: 'UNKNOWN', message: null, permanent: false });
  });
});
