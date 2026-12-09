import { describe, expect, it } from 'vitest';
import { initials } from '@/lib/initials';

describe('avatar initials', () => {
  it('uses the name, then the e-mail address', () => {
    expect(initials({ name: 'Ayşe Yılmaz', email: 'a@x.tr' })).toBe('AY');
    expect(initials({ name: 'ilker', email: 'a@x.tr' })).toBe('İL');
    expect(initials({ name: null, email: 'viewer@demo.local' })).toBe('VD');
  });
});
