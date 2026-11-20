import { describe, expect, it } from 'vitest';

import { maskEmail, maskPhone, toE164 } from '@/lib/phone';

describe('Nigerian phone numbers', () => {
  it.each([
    ['0803 123 4567', '+2348031234567'],
    ['08031234567', '+2348031234567'],
    ['+234 803 123 4567', '+2348031234567'],
    ['+234 (0) 803 123 4567', '+2348031234567'],
    ['2348031234567', '+2348031234567'],
    ['803-123-4567', '+2348031234567'],
    ['+44 7700 900123', '+447700900123'],
  ])('reads %s as %s', (input, expected) => {
    expect(toE164(input)).toBe(expected);
  });

  it.each(['', '12345', '0803 123', 'not a number', '+1'])('refuses %j', (input) => {
    expect(toE164(input)).toBeNull();
  });

  it('masks numbers and emails for staff lists', () => {
    expect(maskPhone('+2348031234567')).toBe('+234803 ••• 4567');
    expect(maskEmail('adaeze@example.com')).toBe('ad••••@example.com');
  });
});
