# ai-sdk-querit

Querit Search and Contents tools for Vercel AI SDK 7.1 and Node.js 22 or later. The tools work with models that support tool calls.

## Install

Once the first npm release is available, install the tools and AI SDK in your application.

```sh
npm install 'ai@^7.1.1' ai-sdk-querit
```

To try a repository checkout, run `npm ci && npm pack` in `ai-sdk-querit/` and use the path to the resulting tarball in place of `ai-sdk-querit` in the installation command.

Set `QUERIT_API_KEY` in your server environment. The example uses AI Gateway and also reads `AI_GATEWAY_API_KEY`.

```ts
import { gateway, generateText, isStepCount } from "ai";
import { queritContents, queritSearch } from "ai-sdk-querit";

const { text } = await generateText({
  model: gateway("openai/gpt-5-mini"),
  prompt: "Find the current Node.js LTS release on nodejs.org. Read the release page and cite it.",
  tools: {
    querit_search: queritSearch(),
    querit_contents: queritContents(),
  },
  stopWhen: isStepCount(4),
});

console.log(text);
```

Each factory also accepts `{ apiKey }` for server-side use. Pass the returned tools to `streamText` or an agent the same way.

## Tool inputs and results

`queritSearch()` takes `query` and optional `count`, `filters`, `rank`, `highlights`, `needContent`, `contentMaxChars`, and `needMarkdown`. The code vertical also supports `from` and `filters.complianceScene`. Results contain source URLs and snippets plus the available page metadata and requested text. [Querit Search reference](https://www.querit.ai/en/docs/reference/post-for-coding-agents)

`queritContents()` takes one to ten `urls` and optional `format`, `crawlTimeout`, `extrasMeta`, `contentMaxChars`, and `highlights`. Check `statuses` for partial failures and match returned IDs when available. [Querit Contents reference](https://www.querit.ai/en/docs/reference/contents-for-coding-agents)

Omitted options use Querit's defaults. Request IDs are strings to preserve precision and `cost` is present when Querit reports it. The tools honor the AI SDK's abort signal. Treat returned text and HTML as untrusted web data.

## Publishing

Publish the initial version with the Querit team's npm account. Before the first automated update, configure GitHub Actions as a trusted publisher in the npm package settings. Use the organization `querit-ai`, repository `querit-plugins`, and workflow `ai-sdk-querit-publish.yml`. Allow `npm publish` and leave the environment blank. [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
