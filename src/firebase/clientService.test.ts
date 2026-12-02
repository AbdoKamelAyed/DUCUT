import { describe, expect, it } from 'vitest';
import { BLUEPRINT_LIMITS, validateAndSanitizeClientInput } from './clientService';

describe('Firebase Blueprint Validation Synchronicity', () => {
  it('normalizes valid client input within blueprint bounds', () => {
    const clean = validateAndSanitizeClientInput({
      clientCode: 'cli-2026',
      companyName: '  Atlas Millwork LLC  ',
      contactName: 'Karim Mansour',
      email: 'karim@atlas.example',
      phone: '+971 50 555 0199',
      creditTier: 'enterprise',
      status: 'active',
    });
    expect(clean.clientCode).toBe('CLI-2026');
    expect(clean.companyName).toBe('Atlas Millwork LLC');
  });

  it('rejects malformed client codes and invalid emails', () => {
    expect(() =>
      validateAndSanitizeClientInput({
        clientCode: 'bad code!',
        companyName: 'Atlas',
        contactName: 'Karim',
        email: 'karim@atlas.example',
        creditTier: 'standard',
        status: 'active',
      })
    ).toThrow();

    expect(() =>
      validateAndSanitizeClientInput({
        clientCode: 'CLI-101',
        companyName: 'Atlas',
        contactName: 'Karim',
        email: 'not-an-email',
        creditTier: 'standard',
        status: 'active',
      })
    ).toThrow();
  });

  it('truncates oversized strings to blueprint limits', () => {
    const longCompany = 'A'.repeat(200);
    const clean = validateAndSanitizeClientInput({
      clientCode: 'CLI-999',
      companyName: longCompany,
      contactName: 'Karim',
      email: 'k@a.co',
      creditTier: 'preferred',
      status: 'active',
    });
    expect(clean.companyName.length).toBe(BLUEPRINT_LIMITS.maxCompanyName);
  });
});
