import { z } from "zod";
import {
  COUNTRY_VALUES,
  FETCH_FORMAT_VALUES,
  LANGUAGE_VALUES,
  QUERIT_CONTENT_MAX_CHARS_LIMIT,
  QUERIT_COUNT_LIMIT,
  QUERIT_CRAWL_TIMEOUT_MAX_SECONDS,
  QUERIT_CRAWL_TIMEOUT_MIN_SECONDS,
  QUERIT_HIGHLIGHT_MAX_CHARACTERS,
  QUERIT_HIGHLIGHT_MIN_CHARACTERS,
  QUERIT_URLS_LIMIT,
  RANK_VALUES,
  RESOURCE_TAG_VALUES,
  VERTICAL_VALUES,
} from "../opencode-querit/src/client.js";

const highlights = z.strictObject({
  query: z.string().trim().min(1).optional().describe("Topic to highlight."),
  maxCharacters: z.number().int()
    .min(QUERIT_HIGHLIGHT_MIN_CHARACTERS)
    .max(QUERIT_HIGHLIGHT_MAX_CHARACTERS)
    .optional(),
});

const contentMaxChars = z.number().int().min(1).max(QUERIT_CONTENT_MAX_CHARS_LIMIT)
  .nullable()
  .optional()
  .describe("Maximum Unicode characters of body text per page. Null or omission requests available content in full.");

const domains = z.array(z.string().trim().min(1));

export const searchInput = z.strictObject({
  query: z.string().trim().min(1).describe("Search terms or a question."),
  count: z.number().int().min(1).max(QUERIT_COUNT_LIMIT).optional(),
  from: z.number().int().min(0).optional().describe("Result offset for the code vertical."),
  needContent: z.boolean().optional().describe("Include available body text when the account has access."),
  contentMaxChars: contentMaxChars.describe("Maximum body characters per result when needContent is true."),
  needMarkdown: z.boolean().optional().describe("Include Markdown when available on an Enterprise plan."),
  highlights: z.union([z.boolean(), highlights]).optional().describe("Extract passages relevant to the query or a supplied topic."),
  filters: z.strictObject({
    sites: z.strictObject({
      include: domains.optional(),
      exclude: domains.optional(),
    }).optional().describe("Hostnames to include or exclude."),
    timeRange: z.strictObject({
      date: z.string().regex(/^(?:[dwmy]\d+|\d{4}-\d{2}-\d{2}to\d{4}-\d{2}-\d{2})$/u)
        .describe("Relative range such as d7 or an absolute YYYY-MM-DDtoYYYY-MM-DD range."),
    }).optional(),
    geo: z.strictObject({
      countries: z.strictObject({ include: z.array(z.enum(COUNTRY_VALUES)) }),
    }).optional(),
    languages: z.strictObject({ include: z.array(z.enum(LANGUAGE_VALUES)) }).optional(),
    vertical: z.enum(VERTICAL_VALUES).optional(),
    resourceTags: z.strictObject({
      include: z.array(z.enum(RESOURCE_TAG_VALUES)),
    }).optional().describe("Resource types for the code vertical."),
    complianceScene: z.enum(["abroad", "domestic", "all"]).optional()
      .describe("Compliance scope for the code vertical."),
  }).optional(),
  rank: z.strictObject({ preference: z.enum(RANK_VALUES) }).optional()
    .describe("Boost relevance or freshness. Omit for the code vertical."),
}).refine(({ filters, rank }) => filters?.vertical !== "code" || rank === undefined, {
  path: ["rank"],
  message: "Rank cannot be used with the code vertical.",
}).refine(({ filters }) => !filters?.resourceTags?.include.length || filters.vertical === "code", {
  path: ["filters", "resourceTags"],
  message: "Resource tags require the code vertical.",
});

const contentsUrl = z.url({ protocol: /^https?$/u }).refine((value) => {
  const url = URL.parse(value);
  return url !== null && !url.username && !url.password;
}, "URLs must not contain credentials.");

export const contentsInput = z.strictObject({
  urls: z.array(contentsUrl).min(1).max(QUERIT_URLS_LIMIT)
    .describe("HTTP or HTTPS page URLs, typically selected from search results."),
  format: z.enum(FETCH_FORMAT_VALUES).optional(),
  crawlTimeout: z.number().int()
    .min(QUERIT_CRAWL_TIMEOUT_MIN_SECONDS)
    .max(QUERIT_CRAWL_TIMEOUT_MAX_SECONDS)
    .optional()
    .describe("Per-page crawl timeout in seconds."),
  extrasMeta: z.boolean().optional().describe("Include available page metadata."),
  contentMaxChars,
  highlights: highlights.optional(),
});
