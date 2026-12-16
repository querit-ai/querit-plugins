const QUERIT_SEARCH_URL = "https://api.querit.ai/v1/search";

function asNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function asStringList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function buildSearchPayload(params = {}) {
  const query = asNonEmptyString(params.query);
  if (!query) {
    throw new Error("A non-empty `query` string is required.");
  }

  const body = { query };

  if (params.count !== undefined && params.count !== null) {
    const count = Number(params.count);
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      throw new Error("`count` must be an integer between 1 and 100.");
    }
    body.count = count;
  }

  if (params.need_content === true) {
    body.needContent = true;
  }

  if (
    params.content_max_chars !== undefined &&
    params.content_max_chars !== null
  ) {
    const maxChars = Number(params.content_max_chars);
    if (!Number.isInteger(maxChars) || maxChars < 1 || maxChars > 1000000) {
      throw new Error(
        "`content_max_chars` must be an integer between 1 and 1000000."
      );
    }
    body.contentMaxChars = maxChars;
  }

  const highlightsQuery = asNonEmptyString(params.highlights_query);
  const hasHighlightsMax =
    params.highlights_max_chars !== undefined &&
    params.highlights_max_chars !== null;
  if (highlightsQuery || hasHighlightsMax) {
    const highlights = {};
    if (highlightsQuery) highlights.query = highlightsQuery;
    if (hasHighlightsMax) {
      const maxChars = Number(params.highlights_max_chars);
      if (!Number.isInteger(maxChars) || maxChars < 100 || maxChars > 8000) {
        throw new Error(
          "`highlights_max_chars` must be an integer between 100 and 8000."
        );
      }
      highlights.maxCharacters = maxChars;
    }
    body.highlights = highlights;
  }

  const filters = {};
  const includeDomains = asStringList(params.include_domains);
  const excludeDomains = asStringList(params.exclude_domains);
  if (includeDomains.length > 0 || excludeDomains.length > 0) {
    filters.sites = {};
    if (includeDomains.length > 0) filters.sites.include = includeDomains;
    if (excludeDomains.length > 0) filters.sites.exclude = excludeDomains;
  }

  const timeRange = asNonEmptyString(params.time_range);
  if (timeRange) {
    filters.timeRange = { date: timeRange };
  }

  const countries = asStringList(params.countries).map((c) => c.toLowerCase());
  if (countries.length > 0) {
    filters.geo = { countries: { include: countries } };
  }

  const languages = asStringList(params.languages).map((l) => l.toLowerCase());
  if (languages.length > 0) {
    filters.languages = { include: languages };
  }

  const vertical = asNonEmptyString(params.vertical);
  if (vertical) {
    if (vertical !== "code" && vertical !== "finance") {
      throw new Error("`vertical` must be \"code\" or \"finance\".");
    }
    filters.vertical = vertical;
  }

  const resourceTags = asStringList(params.resource_tags);
  if (resourceTags.length > 0) {
    filters.resourceTags = { include: resourceTags };
  }

  if (Object.keys(filters).length > 0) {
    body.filters = filters;
  }

  const rankPreference = asNonEmptyString(params.rank_preference);
  if (rankPreference) {
    if (rankPreference !== "relevance" && rankPreference !== "freshness") {
      throw new Error(
        "`rank_preference` must be \"relevance\" or \"freshness\"."
      );
    }
    if (vertical === "code") {
      throw new Error(
        "`rank_preference` cannot be combined with `vertical: \"code\"`."
      );
    }
    body.rank = { preference: rankPreference };
  }

  return body;
}

function formatSearchResponse(payload) {
  const items = Array.isArray(payload?.results?.result)
    ? payload.results.result
    : [];

  const results = items.map((item) => {
    const entry = {
      title: asNonEmptyString(item?.title) || asNonEmptyString(item?.site_name) || asNonEmptyString(item?.url) || "",
      url: asNonEmptyString(item?.url) || "",
      snippet: asNonEmptyString(item?.snippet) || "",
    };
    if (asNonEmptyString(item?.page_age)) entry.page_age = item.page_age;
    if (asNonEmptyString(item?.site_name)) entry.site_name = item.site_name;
    if (Array.isArray(item?.highlights) && item.highlights.length > 0) {
      entry.highlights = item.highlights;
    }
    if (Array.isArray(item?.sentence) && item.sentence.length > 0) {
      entry.content = item.sentence.join(" ");
    }
    return entry;
  });

  const output = {
    search_id: payload?.search_id ?? null,
    took: payload?.took ?? null,
    query: payload?.query_context?.query ?? null,
    results,
  };
  if (payload?.cost && typeof payload.cost === "object") {
    output.cost = payload.cost;
  }
  return output;
}

module.exports = {
  buildSearchPayload,
  formatSearchResponse,
  runtime: {
    handler: async function (params = {}) {
      const callerId = `${this.config?.name || "Querit Web Search"} (v${this.config?.version || "1.0.0"})`;
      try {
        const apiKey =
          asNonEmptyString(this.runtimeArgs?.QUERIT_API_KEY) ||
          asNonEmptyString(process.env.QUERIT_API_KEY);
        if (!apiKey) {
          return "Querit API key is not configured. Set QUERIT_API_KEY in the skill setup or in the AnythingLLM server environment.";
        }

        const body = buildSearchPayload(params);
        if (typeof this.introspect === "function") {
          this.introspect(`${callerId}: Searching Querit for "${body.query}"...`);
        }

        const fetchFn = this._fetch || fetch;
        const response = await fetchFn(QUERIT_SEARCH_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(body),
        });

        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          const detail = asNonEmptyString(payload?.error_msg);
          const searchId = payload?.search_id ? ` (search_id: ${payload.search_id})` : "";
          return `Querit search failed with HTTP ${response.status}${detail ? `: ${detail}` : ""}${searchId}`;
        }
        if (payload?.error_code !== 200) {
          const detail = asNonEmptyString(payload?.error_msg);
          const searchId = payload?.search_id ? ` (search_id: ${payload.search_id})` : "";
          return `Querit search error ${payload?.error_code ?? "unknown"}${detail ? `: ${detail}` : ""}${searchId}`;
        }

        const formatted = formatSearchResponse(payload);
        if (formatted.results.length === 0) {
          return JSON.stringify({ ...formatted, note: "No search results returned." });
        }
        return JSON.stringify(formatted);
      } catch (error) {
        if (typeof this.logger === "function") {
          this.logger(`${callerId} error`, error?.message || String(error));
        }
        return `Querit search failed: ${error?.message || String(error)}`;
      }
    },
  },
};
