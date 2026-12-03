'use strict';

const parseInteger = (value, minimum, maximum, label) => {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${label} must be an integer from ${minimum} to ${maximum}.`);
  }
  return parsed;
};

const parseOptionalBoolean = (value, label) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (value === true || value === 1 || value === '1' || value === 'true') return true;
  if (value === false || value === 0 || value === '0' || value === 'false') return false;
  throw new Error(`${label} must be true or false.`);
};

const parseHighlights = (input) => {
  const rawQuery = input.highlights_query;
  if (rawQuery !== undefined && rawQuery !== null && typeof rawQuery !== 'string') {
    throw new Error('Highlight Query must be text.');
  }
  const query = rawQuery?.trim();
  const maxCharacters = parseInteger(input.highlights_max_characters, 100, 8_000, 'Max Highlight Characters');
  if (!query && maxCharacters === undefined) return undefined;
  return { ...(query ? { query } : {}), ...(maxCharacters === undefined ? {} : { maxCharacters }) };
};

module.exports = { parseHighlights, parseInteger, parseOptionalBoolean };
