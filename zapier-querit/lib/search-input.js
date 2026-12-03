'use strict';

const { messageOf } = require('./sanitize');
const { parseHighlights, parseInteger, parseOptionalBoolean } = require('./inputs');

const MAX_COUNT = 100;
const MAX_CHUNKS_PER_DOC = 3;
const CONTENT_MAX_CHARS_LIMIT = 1_000_000;
const MAX_LIST_ITEMS = 20;

const COUNTRY_VALUES = [
  'argentina',
  'australia',
  'brazil',
  'canada',
  'colombia',
  'france',
  'germany',
  'india',
  'indonesia',
  'japan',
  'mexico',
  'nigeria',
  'philippines',
  'south korea',
  'spain',
  'united kingdom',
  'united states',
];

const LANGUAGE_VALUES = [
  'english',
  'japanese',
  'korean',
  'german',
  'french',
  'spanish',
  'portuguese',
  'russian',
];

const TIME_RANGE_CHOICES = {
  d7: 'Past 7 days',
  w2: 'Past 2 weeks',
  m3: 'Past 3 months',
  y1: 'Past year',
};

// Querit's other time range forms: <unit letter><N> (days, weeks, months, years)
// and an inclusive date range.
const RELATIVE_TIME_RANGE = /^[dwmy][1-9]\d*$/u;
const ABSOLUTE_TIME_RANGE = /^(\d{4}-\d{2}-\d{2})to(\d{4}-\d{2}-\d{2})$/u;

const VERTICAL_CHOICES = {
  code: 'Code',
  finance: 'Finance',
};

const RESOURCE_TAG_CHOICES = {
  qa: 'Q&A pages',
  github: 'GitHub',
};
const RESOURCE_TAG_VALUES = Object.keys(RESOURCE_TAG_CHOICES);

const RANK_PREFERENCE_CHOICES = {
  relevance: 'Relevance',
  freshness: 'Freshness',
};

const toChoices = (values) => Object.fromEntries(
  values.map((value) => [value, value.replace(/\b\w/gu, (letter) => letter.toUpperCase())]),
);

const buildSearchRequest = (inputData) => {
  const query = typeof inputData.query === 'string' ? inputData.query.trim() : '';
  if (!query) throw new Error('Search Query is required.');
  if (query.length > 1000) throw new Error('Search Query must be 1,000 characters or fewer.');

  // Querit applies its own default count; only send one the user chose.
  const count = parseInteger(inputData.count, 1, MAX_COUNT, 'Result Count');
  const chunksPerDoc = parseInteger(inputData.chunks_per_doc, 1, MAX_CHUNKS_PER_DOC, 'Content Chunks per Result');
  const needContent = parseOptionalBoolean(inputData.include_content, 'Include Content');
  const contentMaxChars = parseInteger(
    inputData.content_max_chars,
    1,
    CONTENT_MAX_CHARS_LIMIT,
    'Content Max Characters',
  );
  if (contentMaxChars !== undefined && needContent !== true) {
    throw new Error('Content Max Characters requires Include Content to be on.');
  }

  const highlights = parseOptionalBoolean(inputData.highlights, 'Include Highlights');
  const highlightOptions = parseHighlights(inputData);
  if (highlightOptions?.maxCharacters !== undefined && highlights !== true) {
    throw new Error('Max Highlight Characters requires Include Highlights to be on.');
  }
  if (highlightOptions?.query && highlights === false) {
    throw new Error('Highlight Query requires Include Highlights to be on.');
  }
  const needMarkdown = parseOptionalBoolean(inputData.need_markdown, 'Include Markdown');

  const includeDomains = parseDomains(inputData.include_domains, 'Include Domains');
  const excludeDomains = parseDomains(inputData.exclude_domains, 'Exclude Domains');
  const countries = parseAllowedList(inputData.countries, COUNTRY_VALUES, 'Countries');
  const languages = parseAllowedList(inputData.languages, LANGUAGE_VALUES, 'Languages');
  const timeRange = parseChoice(inputData.time_range, TIME_RANGE_CHOICES, 'Time Range');
  const customTimeRange = parseCustomTimeRange(inputData.time_range_custom);
  if (timeRange && customTimeRange) {
    throw new Error('Use either Time Range or Custom Time Range, not both.');
  }

  const vertical = parseChoice(inputData.vertical, VERTICAL_CHOICES, 'Vertical');
  const resourceTags = parseAllowedList(inputData.resource_tags, RESOURCE_TAG_VALUES, 'Resource Tags');
  if (resourceTags.length && vertical !== 'code') {
    throw new Error('Resource Tags require Vertical to be Code.');
  }

  // Querit rejects rank combined with the code vertical.
  const rankPreference = parseChoice(inputData.rank_preference, RANK_PREFERENCE_CHOICES, 'Rank Preference');
  if (rankPreference && vertical === 'code') {
    throw new Error('Rank Preference is not supported with the Code vertical.');
  }

  const filters = {};

  if (includeDomains.length || excludeDomains.length) {
    filters.sites = {
      ...(includeDomains.length ? { include: includeDomains } : {}),
      ...(excludeDomains.length ? { exclude: excludeDomains } : {}),
    };
  }
  if (timeRange || customTimeRange) filters.timeRange = { date: timeRange || customTimeRange };
  if (countries.length) filters.geo = { countries: { include: countries } };
  if (languages.length) filters.languages = { include: languages };
  if (vertical) filters.vertical = vertical;
  if (resourceTags.length) filters.resourceTags = { include: resourceTags };

  return {
    query,
    ...(count === undefined ? {} : { count }),
    ...(chunksPerDoc === undefined ? {} : { chunksPerDoc }),
    // Querit defaults both toggles to false, so an off toggle is simply not sent.
    ...(highlights || highlightOptions ? { highlights: highlightOptions ?? true } : {}),
    ...(needContent ? { needContent: true } : {}),
    ...(needMarkdown ? { needMarkdown: true } : {}),
    ...(contentMaxChars === undefined ? {} : { contentMaxChars }),
    ...(rankPreference ? { rank: { preference: rankPreference } } : {}),
    ...(Object.keys(filters).length ? { filters } : {}),
  };
};

const parseDomains = (value, label) => {
  const domains = parseList(value);
  for (const domain of domains) {
    if (
      domain.length > 253
      || !domain.includes('.')
      || /\s/u.test(domain)
      || domain.includes('://')
      || /[/?#@]/u.test(domain)
    ) {
      throw new Error(`${label} must contain domain names only.`);
    }
  }
  return domains;
};

const parseAllowedList = (value, allowed, label) => {
  const entries = parseList(value);
  const allowedSet = new Set(allowed);
  if (entries.some((entry) => !allowedSet.has(entry))) {
    throw new Error(`${label} contains an unsupported value.`);
  }
  return entries;
};

const parseList = (value) => {
  if (value === undefined || value === null || value === '') return [];
  const rawValues = Array.isArray(value) ? value : [value];
  const normalized = new Set();

  for (const rawValue of rawValues) {
    if (typeof rawValue !== 'string') throw new Error('Filter values must be text.');
    for (const part of rawValue.split(/[,\n]/u)) {
      const entry = part.trim().toLowerCase();
      if (entry) normalized.add(entry);
    }
  }

  if (normalized.size > MAX_LIST_ITEMS) {
    throw new Error(`Each list filter accepts at most ${MAX_LIST_ITEMS} unique values.`);
  }
  return [...normalized];
};

const parseChoice = (value, choices, label) => {
  if (value === undefined || value === null || value === '') return undefined;
  const normalized = String(value).trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(choices, normalized)) {
    throw new Error(`${label} contains an unsupported value.`);
  }
  return normalized;
};

const parseCustomTimeRange = (value) => {
  if (value === undefined || value === null || value === '') return undefined;
  const normalized = String(value).trim().toLowerCase();
  if (RELATIVE_TIME_RANGE.test(normalized)) return normalized;

  const range = ABSOLUTE_TIME_RANGE.exec(normalized);
  const from = range ? toEpochDay(range[1]) : undefined;
  const to = range ? toEpochDay(range[2]) : undefined;
  if (from === undefined || to === undefined || from > to) {
    throw new Error(
      'Custom Time Range must be a period such as d30, w6, m2, or y3, '
      + 'or a date range like 2026-01-01to2026-03-31 with the start date on or before the end date.',
    );
  }
  return normalized;
};

/** Days since the epoch for a real calendar date written as YYYY-MM-DD; any other input is invalid. */
const toEpochDay = (date) => {
  const epochMs = Date.parse(`${date}T00:00:00.000Z`);
  return Number.isFinite(epochMs) && new Date(epochMs).toISOString().startsWith(date)
    ? epochMs / 86_400_000
    : undefined;
};

const readSearchInput = (z, bundle) => {
  try {
    return buildSearchRequest(bundle.inputData || {});
  } catch (error) {
    throw new z.errors.Error(messageOf(error), 'InvalidInputData', 400);
  }
};

module.exports = {
  COUNTRY_VALUES,
  LANGUAGE_VALUES,
  TIME_RANGE_CHOICES,
  VERTICAL_CHOICES,
  RESOURCE_TAG_CHOICES,
  RANK_PREFERENCE_CHOICES,
  toChoices,
  readSearchInput,
};
