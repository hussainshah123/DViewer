// A JavaScript mirror of core/identity/address_id.cpp, used only to give instant feedback while
// typing. The native core re-validates before it dials anything; this file never decides alone.
//
// An address is ten digits: nine random ones and a Luhn check digit. Spaces, dashes, dots,
// underscores, commas, slashes and parentheses are accepted as separators, exactly as the C++
// parser accepts them, so a pasted "1-234-567-890" or "(123) 456 7890" works.

export type AddressSyntax =
  | 'ok'
  | 'empty'
  | 'notADigit'
  | 'tooShort'
  | 'tooLong'
  | 'checkDigit';

const SEPARATORS = new Set([' ', '\t', '\r', '\n', '\v', '\f', '-', '.', '_', ',', '/', '(', ')']);
const LENGTH = 10;

export function luhnCheckDigit(nine: string): string {
  if (!/^\d{9}$/.test(nine)) {
    return '';
  }
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let d = nine.charCodeAt(i) - 48;
    // Doubled digits are the even payload indices: index 8 sits next to the check digit.
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) {
        d -= 9;
      }
    }
    sum += d;
  }
  return String((10 - (sum % 10)) % 10);
}

export function extractDigits(text: string): { syntax: AddressSyntax; digits: string } {
  let digits = '';
  for (const c of text) {
    if (c >= '0' && c <= '9') {
      if (digits.length === LENGTH) {
        return { syntax: 'tooLong', digits };
      }
      digits += c;
    } else if (!SEPARATORS.has(c)) {
      return { syntax: 'notADigit', digits };
    }
  }
  if (digits.length === 0) {
    return { syntax: 'empty', digits };
  }
  if (digits.length < LENGTH) {
    return { syntax: 'tooShort', digits };
  }
  if (digits[9] !== luhnCheckDigit(digits.slice(0, 9))) {
    return { syntax: 'checkDigit', digits };
  }
  return { syntax: 'ok', digits };
}

// An invite link, in either of the two forms core/invite parses. Recognised here only so the
// connect bar can accept a paste; the token itself is checked by the native core.
export function isInviteLink(text: string): boolean {
  const t = text.trim();
  return /^drs:\/\/invite\/[A-Za-z2-7]{20,}$/i.test(t) || /^https:\/\/[^/]+\/i\/[A-Za-z2-7]{20,}$/i.test(t);
}
