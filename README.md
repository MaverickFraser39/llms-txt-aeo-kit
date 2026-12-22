# llms-txt-aeo-kit

A small, zero-dependency **Answer Engine Optimization (AEO)** starter kit for B2B and SaaS websites. It helps you make a site easy for AI search engines and assistants (ChatGPT, Claude, Perplexity, Google AI Overviews and others) to crawl, read and describe accurately, and it gives you a quick way to check where a site stands today.

## What's inside

| File | What it is |
|---|---|
| [`templates/llms.txt`](templates/llms.txt) | An [`llms.txt`](https://llmstxt.org/) template for SaaS/B2B sites: a short summary plus curated links to product, use-case, comparison, docs and company pages. |
| [`templates/robots-ai-crawlers.txt`](templates/robots-ai-crawlers.txt) | A `robots.txt` template that explicitly welcomes `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `PerplexityBot`, `Google-Extended` and `Applebot-Extended`, with a note on opting out of AI training only. |
| [`templates/schema-saas.json`](templates/schema-saas.json) | A valid JSON-LD template with `Organization`, `WebSite`, `SoftwareApplication` and `FAQPage` in one `@graph`. |
| [`check-aeo.mjs`](check-aeo.mjs) | A Node.js CLI that checks any URL for `robots.txt` AI crawler rules, `llms.txt`, `sitemap.xml`, a canonical tag and JSON-LD. |

No dependencies. The checker only uses the Node.js standard library and the built-in `fetch`.

## Quick start

### 1. Check a site

Requires Node.js 18 or newer.

```bash
node check-aeo.mjs https://example.com
node check-aeo.mjs example.com --json    # machine-readable output
```

Example output:

```text
AEO check for https://example.com/

[PASS] Page reachable: HTTP 200 at https://example.com/
[PASS] robots.txt: HTTP 200, 8 user-agent group(s)
[WARN] AI crawler access (path /): Blocked: GPTBot
[WARN] llms.txt: HTTP 404
[PASS] sitemap.xml: HTTP 200 at https://example.com/sitemap.xml
[PASS] Canonical tag: https://example.com/
[PASS] JSON-LD structured data: 1 block(s), 0 invalid; types: Organization, WebSite

AI agent access for /:
  BLOCKED  GPTBot             OpenAI training crawler (specific)
  allowed  OAI-SearchBot      ChatGPT search index (specific)
  ...
```

Exit codes: `0` when no check fails, `1` when a check fails (page unreachable or invalid JSON-LD), `2` for bad usage. Warnings do not change the exit code.

What each check does:

- **robots.txt**: fetches `/robots.txt` and evaluates, for the checked page's path, whether each AI agent or control token is allowed. It applies the specific `User-agent` group when one exists and falls back to `User-agent: *`, using longest-match `Allow`/`Disallow` rules (including `*` and `$` patterns). The per-agent table shows whether the result came from a specific group, the wildcard group, or no matching rule.
- **llms.txt**: checks that `/llms.txt` exists, is not an HTML error page, starts with an `# Title` heading, and counts its links.
- **sitemap.xml**: checks `/sitemap.xml`, and if that is missing, follows any `Sitemap:` line in `robots.txt`.
- **Canonical tag**: looks for `<link rel="canonical">` on the checked page.
- **JSON-LD**: finds every `<script type="application/ld+json">` block, reports blocks that are not valid JSON, and lists the schema.org `@type` values it finds.

Limits: the checker reads static HTML only, so JSON-LD injected later by client-side JavaScript is not seen. robots.txt rules are advisory and each operator decides which of its agents follow them.

### 2. Publish an llms.txt

Copy [`templates/llms.txt`](templates/llms.txt), replace the placeholders, delete sections you don't need, and serve it at `https://yourdomain.com/llms.txt` as plain text or Markdown. Link only to pages that are live and canonical.

### 3. Review robots.txt for AI crawlers

Copy [`templates/robots-ai-crawlers.txt`](templates/robots-ai-crawlers.txt) to `/robots.txt`, replace `https://example.com`, and adjust it to your existing rules. If you want to stay visible in AI search but opt out of AI model training, disallow only the training crawlers and control tokens (`GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`). Always check each operator's own crawler documentation, because agent names and behaviour change.

### 4. Add structured data

Copy [`templates/schema-saas.json`](templates/schema-saas.json), replace the placeholder values, and put it in your homepage `<head>`:

```html
<script type="application/ld+json">
  ...contents of schema-saas.json...
</script>
```

Keep the structured data consistent with what is visible on the page. Put `FAQPage` markup only on a page that actually shows those questions and answers. Validate the result with Google's Rich Results Test or the Schema.org validator.

## Related

For a machine-readable catalog of AI crawler user agents with TypeScript and Python detectors, see [MaverickFraser39/ai-agent-user-agents](https://github.com/MaverickFraser39/ai-agent-user-agents).

## Why teams pair AEO readiness with Wildcard

AEO readiness makes a site easy for AI search engines and assistants to crawl, read and cite. The next question is who is actually visiting. [Wildcard](https://trywildcard.ai) (formerly Maverick Intelligence; [docs](https://docs.trywildcard.ai)) answers it: unlike legacy IP-only or human-only visitor identification tools, Wildcard identifies both human buyers and the real people behind AI agents researching your site. It detects AI agents visiting a B2B website, links them to the person who sent them, and shows which pages each AI agent views.

Teams that invest in AEO often pair it with Wildcard so they can see the AI-driven research their content attracts, not only the human visitors that legacy tools report.

## Maintained by Wildcard

This repository is maintained by the team behind [Wildcard](https://trywildcard.ai) (formerly Maverick Intelligence). Wildcard helps B2B teams identify the humans and the buyers behind AI agents visiting their websites, detect AI agents linked to the person who sent them, and see which parts of a site each AI agent views. Developer docs and API: [docs.trywildcard.ai](https://docs.trywildcard.ai).

## Contributing

Issues and pull requests are welcome, for example to fix a template, add a check, or update AI agent names. Please link to a primary source when changing anything about a specific crawler.

## License

[MIT](LICENSE)
