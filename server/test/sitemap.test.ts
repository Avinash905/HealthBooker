import { describe, expect, it } from 'vitest';
import { anonymous, createDoctor, useDatabase } from './helpers';

useDatabase();

describe('sitemap', () => {
  it('lists public pages and approved doctors, never pending ones or private areas', async () => {
    const approved = await createDoctor();
    const pending = await createDoctor({ approvalStatus: 'pending' });
    const res = await anonymous().get('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.type).toBe('application/xml');
    expect(res.text).toContain('/doctors</loc>');
    expect(res.text).toContain(`/doctors/${approved.doctor.slug}</loc>`);
    expect(res.text).not.toContain(`/doctors/${pending.doctor.slug}</loc>`);
    expect(res.text).not.toMatch(/\/(app|admin|login|api)\b/);
  });
});
