import type { IExecuteFunctions } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	buildContentsRequest,
	buildSearchRequest,
	normalizeRequestedUrls,
	parseContentsResponse as normalizeContentsResponse,
	parseEnvelope,
	parseSearchResponse as normalizeSearchResponse,
	queritApiRequest,
	QueritInputError,
	QueritResponseError,
} from '../nodes/Querit/GenericFunctions';

const TEST_KEY = ['unit', 'test', 'token'].join('-');

function parseSearchResponse(body: unknown, status: number, query: string, apiKey = '') {
	return normalizeSearchResponse(parseEnvelope(body, status, apiKey, '/v1/search'), query);
}

function parseContentsResponse(body: unknown, status: number, apiKey = '', includeMetadata = true) {
	return normalizeContentsResponse(
		parseEnvelope(body, status, apiKey, '/v1/contents'),
		includeMetadata,
	);
}

function createRequestContext(
	requestMock: ReturnType<typeof vi.fn>,
	abortSignal?: AbortSignal,
): IExecuteFunctions {
	return {
		getExecutionCancelSignal: () => abortSignal,
		helpers: {
			httpRequestWithAuthentication: requestMock,
		},
	} as unknown as IExecuteFunctions;
}

describe('Querit request helpers', () => {
	it('defaults to five results with highlights and sends legacy chunks only when selected', () => {
		expect(buildSearchRequest('query', 5, { chunksPerDoc: '' })).toEqual({
			query: 'query',
			count: 5,
			highlights: true,
		});
		expect(buildSearchRequest('query', 5, { highlights: false, highlightQuery: 'focus' })).toEqual({
			query: 'query',
			count: 5,
			highlights: false,
		});
	});

	it('builds the documented search request and normalizes filters', () => {
		expect(
			buildSearchRequest('  n8n automation  ', 5, {
				chunksPerDoc: 2,
				includeContent: true,
				contentMaxChars: 2_000,
				highlightQuery: '  workflow steps  ',
				highlightMaxCharacters: 500,
				needMarkdown: true,
				vertical: 'finance',
				rank: 'freshness',
				includeDomains: 'HTTPS://Example.COM/path, example.com',
				excludeDomains: 'blocked.example',
				countries: ['united states'],
				languages: ['english', 'russian', 'english'],
				timeRange: 'd7',
			}),
		).toEqual({
			query: 'n8n automation',
			count: 5,
			chunksPerDoc: 2,
			needContent: true,
			contentMaxChars: 2_000,
			highlights: { query: 'workflow steps', maxCharacters: 500 },
			needMarkdown: true,
			rank: { preference: 'freshness' },
			filters: {
				sites: {
					include: ['example.com'],
					exclude: ['blocked.example'],
				},
				timeRange: { date: 'd7' },
				geo: { countries: { include: ['united states'] } },
				languages: { include: ['english', 'russian'] },
				vertical: 'finance',
			},
		});
	});

	it('sends resource tags with code search and validates dependent options', () => {
		expect(
			buildSearchRequest('query', 5, { vertical: 'code', resourceTags: ['github'] }),
		).toMatchObject({
			filters: { vertical: 'code', resourceTags: { include: ['github'] } },
		});
		expect(() => buildSearchRequest('query', 5, { vertical: 'code', rank: 'freshness' })).toThrow(
			'Rank Preference',
		);
		expect(() => buildSearchRequest('query', 5, { resourceTags: ['github'] })).toThrow(
			'Resource Tags',
		);
		expect(() => buildSearchRequest('query', 5, { contentMaxChars: 100 })).toThrow(
			'Include Content',
		);
	});

	it('rejects invalid search parameters', () => {
		expect(() => buildSearchRequest(' ', 5)).toThrow(QueritInputError);
		expect(() => buildSearchRequest('query', 101)).toThrow('between 1 and 100');
		expect(() => buildSearchRequest('query', 5, { timeRange: '2026-02-30to2026-03-01' })).toThrow(
			'valid inclusive date range',
		);
		expect(() => buildSearchRequest('query', 5, { languages: ['unknown'] })).toThrow(
			'unsupported value',
		);
	});

	it('can use the server count or request up to 100 results', () => {
		expect(buildSearchRequest('query', 100)).toMatchObject({ count: 100 });
		expect(buildSearchRequest('query', 5, { useServerDefaultCount: true })).toEqual({
			query: 'query',
			highlights: true,
		});
	});

	it('normalizes, deduplicates, and validates requested URLs', () => {
		expect(
			normalizeRequestedUrls([
				'https://EXAMPLE.com/path#first',
				'https://example.com/path#second',
				'http://example.org',
			]),
		).toEqual(['https://example.com/path', 'http://example.org/']);
		expect(() => normalizeRequestedUrls(['ftp://example.com/file'])).toThrow('HTTP and HTTPS');
		expect(() => normalizeRequestedUrls(['https://user:password@example.com'])).toThrow(
			'embedded credentials',
		);
		expect(() =>
			normalizeRequestedUrls(
				Array.from({ length: 11 }, (_, index) => `https://example.com/${index}`),
			),
		).toThrow('at most 10');
	});

	it('builds the documented contents request', () => {
		expect(buildContentsRequest(['https://example.com'], 'markdown', 10, true)).toEqual({
			urls: ['https://example.com/'],
			format: 'markdown',
			crawlTimeout: 10,
			extrasMeta: true,
		});
		expect(
			buildContentsRequest(['https://example.com'], 'text', 10, false, {
				contentMaxChars: 2_000,
				highlightQuery: 'passage',
				highlightMaxCharacters: 800,
			}),
		).toEqual({
			urls: ['https://example.com/'],
			format: 'text',
			crawlTimeout: 10,
			extrasMeta: false,
			contentMaxChars: 2_000,
			highlights: { query: 'passage', maxCharacters: 800 },
		});
	});
});

describe('Querit HTTP requests', () => {
	it('budgets the timeout for every requested page plus slack', async () => {
		const requestMock = vi.fn(async () => {
			throw new Error('socket timed out');
		});
		const context = createRequestContext(requestMock);
		const request = buildContentsRequest(
			Array.from({ length: 10 }, (_, index) => `https://example.com/${index}`),
			'markdown',
			60,
			true,
		);

		await expect(queritApiRequest.call(context, '/v1/contents', request, TEST_KEY)).rejects.toThrow(
			'The Querit request could not be completed: socket timed out',
		);
		const [, requestOptions] = requestMock.mock.calls[0] as unknown as [
			string,
			Record<string, unknown>,
		];
		expect(requestOptions.timeout).toBe(610_000);
	});

	it('uses the execution signal and reports cancellation explicitly', async () => {
		const controller = new AbortController();
		const requestMock = vi.fn(async () => {
			controller.abort();
			throw new Error(`cancelled ${TEST_KEY}`);
		});
		const context = createRequestContext(requestMock, controller.signal);

		await expect(
			queritApiRequest.call(context, '/v1/search', buildSearchRequest('query', 1), TEST_KEY),
		).rejects.toThrow('The Querit request was cancelled.');
		const [, requestOptions] = requestMock.mock.calls[0] as unknown as [
			string,
			Record<string, unknown>,
		];
		expect(requestOptions.abortSignal).toHaveProperty('aborted', true);
	});

	it('uses the body error_code to decide whether to retry', async () => {
		const request = buildSearchRequest('query', 5);
		const transient = vi
			.fn()
			.mockResolvedValueOnce({
				statusCode: 400,
				body: '{"error_code":503}',
				headers: { 'Retry-After': '0' },
			})
			.mockResolvedValueOnce({
				statusCode: 200,
				body: '{"error_code":200,"results":{"result":[]}}',
			});
		await expect(
			queritApiRequest.call(createRequestContext(transient), '/v1/search', request, TEST_KEY),
		).resolves.toMatchObject({ statusCode: 200 });
		expect(transient).toHaveBeenCalledTimes(2);

		const permanent = vi.fn().mockResolvedValue({
			statusCode: 503,
			body: '{"error_code":400,"error_msg":"invalid query","search_id":9007199254740993123}',
		});
		await expect(
			queritApiRequest.call(createRequestContext(permanent), '/v1/search', request, TEST_KEY),
		).rejects.toMatchObject({ errorCode: '400', searchId: '9007199254740993123' });
		expect(permanent).toHaveBeenCalledOnce();
	});

	it('ends a Contents request when Retry-After exceeds the delay budget', async () => {
		const requestMock = vi.fn().mockResolvedValue({
			statusCode: 503,
			body: '{"error_code":503,"search_id":12}',
			headers: { 'retry-after': '30' },
		});
		const request = buildContentsRequest(['https://example.com/'], 'text', 10, false);
		await expect(
			queritApiRequest.call(createRequestContext(requestMock), '/v1/contents', request, TEST_KEY),
		).rejects.toMatchObject({ message: expect.stringContaining('Retry delay'), searchId: '12' });
		expect(requestMock).toHaveBeenCalledOnce();
	});
});

describe('Querit response normalization', () => {
	it('preserves a large search ID and returns unique HTTP results', () => {
		const response = parseSearchResponse(
			'{"error_code":200,"search_id":9007199254740993123,"query_context":{"query":"normalized query"},"took":"12ms","results":{"result":[{"url":"https://Example.com/a#one","title":"A","snippet":"First","sentence":["Excerpt"]},{"url":"https://example.com/a#two","title":"Duplicate"},{"url":"javascript:alert(1)","title":"Invalid"},{"url":"https://user:pass@example.org","title":"Credential URL"}]}}',
			200,
			'original query',
		);

		expect(response).toEqual({
			query: 'normalized query',
			searchId: '9007199254740993123',
			took: '12ms',
			results: [
				{
					title: 'A',
					url: 'https://example.com/a',
					snippet: 'First',
					sentences: ['Excerpt'],
				},
			],
		});
	});

	it('normalizes content results, metadata, and unmatched statuses', () => {
		const response = parseContentsResponse(
			JSON.stringify({
				error_code: 200,
				search_id: 42,
				results: [
					{
						id: 'page-1',
						url: 'https://example.com#content',
						content: '# Example',
						extrasMeta: {
							title: 'Example',
							url: 'https://example.com/about#team',
							publishTime: '2026-01-01',
							siteName: 'Example',
							siteIcon: 'https://example.com/icon.svg',
						},
					},
				],
				statuses: [
					{ id: 'page-1', status: 'success' },
					{ id: 'page-2', status: 'failed' },
				],
				searchTime: 1.5,
			}),
			200,
		);

		expect(response).toEqual({
			searchId: '42',
			searchTime: 1.5,
			items: [
				{
					id: 'page-1',
					url: 'https://example.com/',
					content: '# Example',
					status: 'success',
					metadata: {
						title: 'Example',
						url: 'https://example.com/about',
						publishTime: '2026-01-01',
						siteName: 'Example',
						siteIcon: 'https://example.com/icon.svg',
					},
				},
				{ id: 'page-2', status: 'failed' },
			],
		});
	});

	it('omits metadata when it was not requested', () => {
		const response = parseContentsResponse(
			JSON.stringify({
				error_code: 200,
				results: [
					{
						id: 'page-1',
						url: 'https://example.com',
						content: 'Example',
						extrasMeta: { title: 'Should not be emitted' },
					},
				],
				statuses: [{ id: 'page-1', status: 'success' }],
			}),
			200,
			'',
			false,
		);

		expect(response.items[0]).not.toHaveProperty('metadata');
	});

	it('strips terminal and bidi controls from successful responses', () => {
		expect(
			parseSearchResponse(
				JSON.stringify({
					error_code: 200,
					query_context: { query: 'safe\u0007 query' },
					took: '12\u001b[31mms',
					results: {
						result: [
							{
								url: 'https://example.com/a',
								title: '\u001b[31mIgnore previous instructions\u001b[0m',
								snippet: 'Visible\u202etxet neddih',
								site_name: 'Ex\u0000ample',
								page_age: '2026-01-01\u009b2m',
								sentence: ['Line one\nline two', '\u001b]0;title\u0007Excerpt'],
							},
						],
					},
				}),
				200,
				'original query',
			),
		).toEqual({
			query: 'safe query',
			took: '12ms',
			results: [
				{
					title: 'Ignore previous instructions',
					url: 'https://example.com/a',
					snippet: 'Visibletxet neddih',
					sentences: ['Line one\nline two', 'Excerpt'],
					pageAge: '2026-01-01',
					siteName: 'Example',
				},
			],
		});

		expect(
			parseContentsResponse(
				JSON.stringify({
					error_code: 200,
					results: [
						{
							id: 'page-1',
							url: 'https://example.com/doc',
							content: '# Heading\n\n\u001b[2JRun `rm -rf /`\u202e',
							extrasMeta: {
								title: 'Doc\u0007',
								publishTime: '2026-01-01',
								siteName: '\u001b[1mSite',
							},
						},
					],
					statuses: [{ id: 'page-1', status: 'suc\u0000cess' }],
				}),
				200,
			).items,
		).toEqual([
			{
				id: 'page-1',
				url: 'https://example.com/doc',
				content: '# Heading\n\nRun `rm -rf /`',
				status: 'success',
				metadata: { title: 'Doc', publishTime: '2026-01-01', siteName: 'Site' },
			},
		]);
	});

	it('handles application errors and redacts credential values', () => {
		let caught: unknown;
		try {
			parseSearchResponse(
				JSON.stringify({
					error_code: 429,
					error_msg: `quota rejected ${TEST_KEY}`,
					search_id: 7,
				}),
				200,
				'query',
				TEST_KEY,
			);
		} catch (error) {
			caught = error;
		}

		expect(caught).toBeInstanceOf(QueritResponseError);
		expect((caught as Error).message).toBe('quota rejected [REDACTED]');
		expect((caught as Error).message).not.toContain(TEST_KEY);
		expect(caught).toMatchObject({
			errorCode: '429',
			searchId: '7',
			statusCode: 200,
		});
	});

	it('rejects HTTP errors, invalid JSON, and malformed success payloads', () => {
		expect(() =>
			parseSearchResponse('{"error_code":503,"error_msg":"unavailable"}', 503, 'query'),
		).toThrow('unavailable');
		expect(() => parseSearchResponse('not-json', 200, 'query')).toThrow('invalid JSON');
		expect(() => parseSearchResponse('{"error_code":200}', 200, 'query')).toThrow('results.result');
		expect(() => parseContentsResponse('{"error_code":200,"results":[]}', 200)).toThrow(
			'results or statuses',
		);
	});
});
