'use strict';

const { fetchQueritContents, MAX_CONTENTS_CRAWL_TIMEOUT_SECONDS, normalizeHttpUrl } = require('../lib/querit');
const { parseHighlights, parseInteger, parseOptionalBoolean } = require('../lib/inputs');
const { messageOf } = require('../lib/sanitize');

const FORMATS = { markdown: 'Markdown', text: 'Text', html: 'HTML' };

const buildRequest = (input) => {
  const values = Array.isArray(input.urls) ? input.urls : [input.urls];
  const entries = values.flatMap((value) => typeof value === 'string' ? value.split(/\r?\n/u) : [value])
    .filter((value) => value !== undefined && value !== null && value !== '');
  if (entries.length < 1 || entries.length > 10) throw new Error('Enter 1 to 10 URLs.');
  const normalized = entries.map(normalizeHttpUrl);
  if (normalized.some((url) => !url)) throw new Error('Enter valid HTTP(S) URLs without embedded credentials.');
  const urls = [...new Set(normalized)];
  const format = input.format || undefined;
  if (format && !Object.hasOwn(FORMATS, format)) throw new Error('Select Markdown, Text, or HTML.');
  const crawlTimeout = parseInteger(input.crawl_timeout, 1, MAX_CONTENTS_CRAWL_TIMEOUT_SECONDS, 'Crawl Timeout');
  const extrasMeta = parseOptionalBoolean(input.include_metadata, 'Include Metadata');
  const contentMaxChars = parseInteger(input.content_max_chars, 1, 1_000_000, 'Content Max Characters');
  const includeHighlights = parseOptionalBoolean(input.highlights, 'Include Highlights');
  const highlights = parseHighlights(input);
  if (highlights && includeHighlights === false) throw new Error('Highlight options require Include Highlights.');
  return {
    urls,
    ...(format ? { format } : {}),
    ...(crawlTimeout === undefined ? {} : { crawlTimeout }),
    ...(extrasMeta === undefined ? {} : { extrasMeta }),
    ...(contentMaxChars === undefined ? {} : { contentMaxChars }),
    ...(includeHighlights || highlights ? { highlights: highlights ?? {} } : {}),
  };
};

module.exports = {
  key: 'fetch_content',
  noun: 'Page Content',
  display: {
    label: 'Fetch Web Content',
    description: 'Fetches page content and crawl statuses for up to 10 URLs.',
  },
  operation: {
    inputFields: [
      { key: 'urls', label: 'URLs', type: 'string', list: true, required: true, helpText: 'Enter 1 to 10 HTTP(S) URLs.' },
      { key: 'format', label: 'Content Format', type: 'string', choices: FORMATS, helpText: 'Querit defaults to Markdown.' },
      { key: 'crawl_timeout', label: 'Crawl Timeout', type: 'integer', helpText: `Seconds per page (1–${MAX_CONTENTS_CRAWL_TIMEOUT_SECONDS}). Querit defaults to 10.` },
      { key: 'include_metadata', label: 'Include Metadata', type: 'boolean', helpText: 'Request titles, sites, and publication times.' },
      { key: 'content_max_chars', label: 'Content Max Characters', type: 'integer', helpText: 'Unicode code points per page (1–1,000,000).' },
      { key: 'highlights', label: 'Include Highlights', type: 'boolean' },
      { key: 'highlights_query', label: 'Highlight Query', type: 'string' },
      { key: 'highlights_max_characters', label: 'Max Highlight Characters', type: 'integer', helpText: 'Length limit per URL (100–8,000).' },
    ],
    async perform(z, bundle) {
      let request;
      try {
        request = buildRequest(bundle.inputData || {});
      } catch (error) {
        throw new z.errors.Error(messageOf(error), 'InvalidInputData', 400);
      }
      return fetchQueritContents(z, bundle, request);
    },
    sample: {
      search_id: '123456789',
      search_time: 1,
      cost: 'USD 0.000000',
      results: [{
        fetch_id: 'example-fetch', url: 'https://example.com/', content: 'Example body.',
        highlights: 'Example highlight.', title: 'Example', metadata_url: 'https://example.com/',
        publish_time: '2026-01-01', site_name: 'Example', site_icon: 'https://example.com/favicon.ico',
      }],
      statuses: [{ fetch_id: 'example-fetch', status: 'success', url: 'https://example.com/' }],
      unmatched_urls: [],
    },
    outputFields: [
      { key: 'search_id', label: 'Search ID', type: 'string' },
      { key: 'search_time', label: 'Server Time (Seconds)', type: 'integer' },
      { key: 'cost', label: 'Request Cost', type: 'string' },
      { key: 'results[]fetch_id', label: 'Page Fetch ID', type: 'string' },
      { key: 'results[]url', label: 'Page URL', type: 'string' },
      { key: 'results[]content', label: 'Body', type: 'string' },
      { key: 'results[]highlights', label: 'Highlights', type: 'string' },
      { key: 'results[]title', label: 'Title', type: 'string' },
      { key: 'results[]metadata_url', label: 'Metadata URL', type: 'string' },
      { key: 'results[]publish_time', label: 'Publication Time', type: 'string' },
      { key: 'results[]site_name', label: 'Site Name', type: 'string' },
      { key: 'results[]site_icon', label: 'Site Icon URL', type: 'string' },
      { key: 'statuses[]fetch_id', label: 'Status Fetch ID', type: 'string' },
      { key: 'statuses[]status', label: 'Crawl Status', type: 'string' },
      { key: 'statuses[]url', label: 'Status URL', type: 'string' },
      { key: 'unmatched_urls', label: 'URLs Without a Matched Result', type: 'string', list: true },
    ],
  },
};
