/**
 * opencode-querit — Querit web search for OpenCode v2. The plugin registers
 * Querit as a websearch provider (powering OpenCode's built-in `websearch`
 * tool) plus a `web_fetch` custom tool backed by Querit's /v1/contents API.
 * Both call the public Querit API (`POST https://api.querit.ai/v1/search` and
 * `/v1/contents`) with a Bearer key resolved per call from the plugin options
 * or `QUERIT_API_KEY`.
 *
 * Register via `opencode.json`:
 * ```json
 * { "plugins": [{ "package": "opencode-querit", "options": { "count": 8 } }] }
 * ```
 * @module opencode-querit
 */
import type { Plugin, WebSearch } from "@opencode/plugin";
import type { Result } from "@opencode/plugin/promise/tool";
import { z } from "zod";
import { type QueritClientOptions, type QueritContentsRequest, type QueritContentsResponse, type QueritSearchRequest, type QueritSearchResponse } from "./client.js";
import { type OpenCodeQueritOptions, type QueritConfig } from "./config.js";
/** Provider id under which Querit is registered with the websearch domain. */
export declare const QUERIT_PROVIDER_ID = "querit";
export interface QueritClientLike {
    search(request: QueritSearchRequest, signal?: AbortSignal): Promise<QueritSearchResponse>;
    contents(request: QueritContentsRequest, signal?: AbortSignal): Promise<QueritContentsResponse>;
}
export interface QueritPluginOptions extends OpenCodeQueritOptions {
    /**
     * Make Querit the default websearch provider at startup. Defaults to false:
     * the built-in websearch tool then offers Querit in its first-use provider
     * form, and the user can pin it via config `websearch.provider` without the
     * plugin overriding that choice on every launch.
     */
    setDefault?: boolean;
    /** Client factory used by tests; defaults to `QueritClient`. */
    clientFactory?: (options: QueritClientOptions) => QueritClientLike;
}
/** The part of the host's tool execution context the fetch tool reads. */
interface QueritToolContext {
    /** Aborts when the host interrupts or stops the call; reading it opts the tool into a cooperative stop. */
    readonly signal: AbortSignal;
}
declare const searchInput: z.ZodObject<{
    query: z.ZodString;
    count: z.ZodOptional<z.ZodNumber>;
    timeRange: z.ZodOptional<z.ZodString>;
    countries: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        argentina: "argentina";
        australia: "australia";
        brazil: "brazil";
        canada: "canada";
        colombia: "colombia";
        france: "france";
        germany: "germany";
        india: "india";
        indonesia: "indonesia";
        japan: "japan";
        mexico: "mexico";
        nigeria: "nigeria";
        philippines: "philippines";
        "south korea": "south korea";
        spain: "spain";
        "united kingdom": "united kingdom";
        "united states": "united states";
    }>>>;
    languages: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        english: "english";
        japanese: "japanese";
        korean: "korean";
        german: "german";
        french: "french";
        spanish: "spanish";
        portuguese: "portuguese";
        russian: "russian";
    }>>>;
    includeDomains: z.ZodOptional<z.ZodArray<z.ZodString>>;
    excludeDomains: z.ZodOptional<z.ZodArray<z.ZodString>>;
    vertical: z.ZodOptional<z.ZodEnum<{
        code: "code";
        finance: "finance";
    }>>;
    resourceTags: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        qa: "qa";
        github: "github";
    }>>>;
    rank: z.ZodOptional<z.ZodEnum<{
        relevance: "relevance";
        freshness: "freshness";
    }>>;
    highlights: z.ZodOptional<z.ZodUnion<readonly [z.ZodBoolean, z.ZodObject<{
        query: z.ZodOptional<z.ZodString>;
        maxCharacters: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>]>>;
    includeContent: z.ZodOptional<z.ZodBoolean>;
    contentMaxChars: z.ZodOptional<z.ZodNumber>;
    needMarkdown: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
declare const fetchInput: z.ZodObject<{
    url: z.ZodOptional<z.ZodString>;
    urls: z.ZodOptional<z.ZodArray<z.ZodString>>;
    format: z.ZodOptional<z.ZodEnum<{
        text: "text";
        markdown: "markdown";
        html: "html";
    }>>;
    crawl_timeout: z.ZodOptional<z.ZodNumber>;
    include_metadata: z.ZodOptional<z.ZodBoolean>;
    max_chars: z.ZodOptional<z.ZodNumber>;
    highlights: z.ZodOptional<z.ZodBoolean>;
    highlight_query: z.ZodOptional<z.ZodString>;
    highlight_max_chars: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
type FetchInput = z.infer<typeof fetchInput>;
export interface QueritWebSearchProvider {
    readonly id: string;
    readonly name: string;
    readonly execute: (input: {
        query: string;
    }, context: {
        readonly signal: AbortSignal;
    }) => Promise<readonly WebSearch.Result[]>;
}
interface QueritFetchTool {
    readonly name: string;
    readonly description: string;
    readonly input: typeof fetchInput;
    readonly execute: (input: FetchInput, context: QueritToolContext) => Promise<Result>;
}
export declare function createQueritSearchTool(options?: QueritPluginOptions): {
    name: string;
    description: string;
    input: z.ZodObject<{
        query: z.ZodString;
        count: z.ZodOptional<z.ZodNumber>;
        timeRange: z.ZodOptional<z.ZodString>;
        countries: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            argentina: "argentina";
            australia: "australia";
            brazil: "brazil";
            canada: "canada";
            colombia: "colombia";
            france: "france";
            germany: "germany";
            india: "india";
            indonesia: "indonesia";
            japan: "japan";
            mexico: "mexico";
            nigeria: "nigeria";
            philippines: "philippines";
            "south korea": "south korea";
            spain: "spain";
            "united kingdom": "united kingdom";
            "united states": "united states";
        }>>>;
        languages: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            english: "english";
            japanese: "japanese";
            korean: "korean";
            german: "german";
            french: "french";
            spanish: "spanish";
            portuguese: "portuguese";
            russian: "russian";
        }>>>;
        includeDomains: z.ZodOptional<z.ZodArray<z.ZodString>>;
        excludeDomains: z.ZodOptional<z.ZodArray<z.ZodString>>;
        vertical: z.ZodOptional<z.ZodEnum<{
            code: "code";
            finance: "finance";
        }>>;
        resourceTags: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            qa: "qa";
            github: "github";
        }>>>;
        rank: z.ZodOptional<z.ZodEnum<{
            relevance: "relevance";
            freshness: "freshness";
        }>>;
        highlights: z.ZodOptional<z.ZodUnion<readonly [z.ZodBoolean, z.ZodObject<{
            query: z.ZodOptional<z.ZodString>;
            maxCharacters: z.ZodOptional<z.ZodNumber>;
        }, z.core.$strict>]>>;
        includeContent: z.ZodOptional<z.ZodBoolean>;
        contentMaxChars: z.ZodOptional<z.ZodNumber>;
        needMarkdown: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>;
    execute({ query, ...overrides }: z.infer<typeof searchInput>, context: QueritToolContext): Promise<Result>;
};
/**
 * Build the Querit websearch provider registered with OpenCode's websearch
 * domain. Every execution resolves the config and API key from the current
 * environment so a restarted host (or a changed env) is picked up per query.
 */
export declare function createQueritWebSearchProvider(options?: QueritPluginOptions): QueritWebSearchProvider;
/** Build the `web_fetch` custom tool backed by Querit's /v1/contents API. */
export declare function createQueritFetchTool(options?: QueritPluginOptions): QueritFetchTool;
export declare const QueritPlugin: Plugin.Plugin;
export default QueritPlugin;
/**
 * Build the /v1/search request body from the resolved config. A parameter the
 * user did not set is omitted, so Querit's server default applies; `rank` is
 * dropped for the code vertical, which rejects it with a 400.
 */
export declare function buildSearchRequest(config: QueritConfig, query: string): QueritSearchRequest;
/**
 * Map a Querit search response to OpenCode's WebSearch.Result shape. Every
 * remote string is sanitized and capped; the total content budget is
 * `maxOutputChars` across all results.
 */
export declare function toWebSearchResults(response: QueritSearchResponse, config: QueritConfig): WebSearch.Result[];
/** Validate and normalize requested URLs: HTTP(S) only, no embedded credentials, at most 10 unique. */
export declare function normalizeRequestedUrls(singleUrl?: string, multipleUrls?: string[]): string[];
