/**
 * A phone number in international format, or undefined. Ten digits without a country code are taken as an Indian mobile
 * number. Used by the form and by the server. The number is not verified and never used to log in, but it can belong to one account only.
 */
export function parsePhone(value) {
  if (typeof value !== 'string' || value.length > 40) return undefined;
  const digits = value.replace(/[\s().-]/g, '');
  const number = /^0?[6-9]\d{9}$/.test(digits) ? `+91${digits.slice(-10)}` : digits;
  if (number.startsWith('+91')) return /^\+91[6-9]\d{9}$/.test(number) ? number : undefined;
  return /^\+[1-9]\d{7,14}$/.test(number) ? number : undefined;
}
