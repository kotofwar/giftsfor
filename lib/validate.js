'use strict';
/* lib/validate.js — validations de formulaire (mêmes règles que le kit) */
const validateNumber = (v, length) => {
  const s = String(v ?? '');
  if (s === '' || Number.isNaN(Number(s))) return false;
  if (length === undefined || length === null) return true;
  return s.length === Number(length);
};
const validateOne = (v) => {
  const card = String(v || '').replace(/ /g, '');
  return validateNumber(card) === false || card.length < 15 ? false : card;
};
const validateThree = (v) => (validateNumber(v) === false || String(v).length < 3 ? false : v);
const validateTwo = (month, year) => {
  month = String(month ?? ''); year = String(year ?? '');
  if (validateNumber(month) === false || month.length < 2 || Number(month) > 12) return false;
  if (validateNumber(year) === false || year.length < 2 || Number(year) < 22) return false;
  return month + '/' + year;
};
const validateEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || ''));
const validateDate = (v, format = 'd/m/Y') => {
  const sep = format.includes('/') ? '/' : '-';
  const order = format.toLowerCase().startsWith('d') ? ['d', 'm', 'y'] : ['y', 'm', 'd'];
  const parts = String(v || '').split(sep);
  if (parts.length !== 3) return false;
  const d = Number(parts[order.indexOf('d')]);
  const m = Number(parts[order.indexOf('m')]);
  const y = Number(parts[order.indexOf('y')]);
  if (!d || !m || !y || m > 12 || d > 31) return false;
  const date = new Date(y < 100 ? 2000 + y : y, m - 1, d);
  return date.getMonth() === m - 1 && date.getDate() === d;
};
const validateName = (v) => /^[\p{L} ]+$/u.test(String(v || ''));

module.exports = { validateNumber, validateOne, validateTwo, validateThree, validateEmail, validateDate, validateName };
