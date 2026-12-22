#!/usr/bin/env node
// check-aeo.mjs - zero-dependency AEO / AI-search readiness check for any URL.
// Requires Node.js 18 or newer. Usage: node check-aeo.mjs <url> [--json]

const AI_AGENTS = [
  ["GPTBot", "OpenAI training crawler"],
  ["OAI-SearchBot", "ChatGPT search index"],
  ["ChatGPT-User", "ChatGPT user-requested fetches"],
  ["ClaudeBot", "Anthropic training crawler"],
  ["Claude-SearchBot", "Claude search index"],
  ["Claude-User", "Claude user-requested fetches"],
  ["PerplexityBot", "Perplexity search index"],
  ["Perplexity-User", "Perplexity user-requested fetches"],
  ["Google-Extended", "Google Gemini training/grounding control token"],
  ["Applebot-Extended", "Apple generative AI training control token"],
];

const UA = "check-aeo/1.0 (+https://github.com/MaverickFraser39/llms-txt-aeo-kit)";

async function get(url) {
  try {
    const res = await fetch(url, { redirect: "follow", headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(15000) });
    const text = await res.text();
    return { ok: res.ok, status: res.status, url: res.url, type: res.headers.get("content-type") || "", text };
  } catch (err) {
    return { ok: false, status: 0, url, type: "", text: "", error: String(err && err.cause ? err.cause.code || err.cause : err) };
  }
}

// ---- robots.txt ----
function parseRobots(text) {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (let raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (current && (key === "allow" || key === "disallow")) current.rules.push({ type: key, path: value });
    }
  }
  const sitemaps = [...text.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map((m) => m[1]);
  return { groups, sitemaps };
}

function patternToRegex(pattern) {
  let anchored = false;
  let p = pattern;
  if (p.endsWith("$")) { anchored = true; p = p.slice(0, -1); }
  const body = p.split("*").map((s) => s.replace(/[.+?^\${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp("^" + body + (anchored ? "$" : ""));
}

// Returns true if the group allows fetching path (Google-style longest-match rule).
function groupAllows(group, path) {
  let best = null;
  for (const rule of group.rules) {
    if (rule.type === "disallow" && rule.path === "") continue; // "Disallow:" means allow all
    if (!rule.path) continue;
    if (!patternToRegex(rule.path).test(path)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.type === "allow")) best = rule;
  }
  return best ? best.type === "allow" : true;
}

function agentAccess(robots, token, path) {
  const t = token.toLowerCase();
  let matched = robots.groups.filter((g) => g.agents.includes(t));
  let via = "specific";
  if (!matched.length) {
    matched = robots.groups.filter((g) => g.agents.includes("*"));
    via = "wildcard";
  }
  if (!matched.length) return { allowed: true, via: "no matching group" };
  const allowed = matched.every((g) => groupAllows(g, path));
  return { allowed, via };
}

// ---- HTML ----
function attr(tag, name) {
  const m = tag.match(new RegExp("\\s" + name + "\\s*=\\s*(\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i"));
  return m ? (m[2] ?? m[3] ?? m[4] ?? "") : null;
}

function findCanonical(html) {
  for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
    const rel = (attr(tag, "rel") || "").toLowerCase().split(/\s+/);
    if (rel.includes("canonical")) return attr(tag, "href");
  }
  return null;
}

function findJsonLd(html) {
  const blocks = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const type = (attr("<script " + m[1] + ">", "type") || "").toLowerCase();
    if (type !== "application/ld+json") continue;
    try {
      blocks.push({ valid: true, data: JSON.parse(m[2].trim()) });
    } catch (e) {
      blocks.push({ valid: false, error: e.message });
    }
  }
  const types = new Set();
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    const t = node["@type"];
    if (typeof t === "string") types.add(t);
    else if (Array.isArray(t)) t.forEach((x) => typeof x === "string" && types.add(x));
    for (const v of Object.values(node)) if (v && typeof v === "object") walk(v);
  };
  blocks.filter((b) => b.valid).forEach((b) => walk(b.data));
  return { blocks, types: [...types] };
}

function looksLikeHtml(res) {
  return /html/i.test(res.type) || /^\s*<(!doctype|html)/i.test(res.text);
}

async function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const input = args.find((a) => !a.startsWith("--"));
  if (!input) {
    console.error("Usage: node check-aeo.mjs <url> [--json]");
    process.exit(2);
  }
  let target;
  try {
    target = new URL(/^https?:\/\//i.test(input) ? input : "https://" + input);
  } catch {
    console.error("Invalid URL: " + input);
    process.exit(2);
  }

  const page = await get(target.href);
  const origin = new URL(page.url || target.href).origin;
  const path = new URL(page.url || target.href).pathname || "/";
  const [robotsRes, llmsRes, sitemapRes] = await Promise.all([
    get(origin + "/robots.txt"),
    get(origin + "/llms.txt"),
    get(origin + "/sitemap.xml"),
  ]);

  const checks = [];
  const add = (name, status, detail) => checks.push({ name, status, detail });

  add("Page reachable", page.ok ? "pass" : "fail", page.status ? "HTTP " + page.status + " at " + page.url : "Request failed: " + page.error);

  // robots.txt
  let robots = null;
  const robotsIsText = robotsRes.ok && !looksLikeHtml(robotsRes);
  if (robotsIsText) {
    robots = parseRobots(robotsRes.text);
    add("robots.txt", "pass", "HTTP " + robotsRes.status + ", " + robots.groups.length + " user-agent group(s)");
  } else {
    add("robots.txt", robotsRes.status === 404 || (robotsRes.ok && looksLikeHtml(robotsRes)) ? "warn" : "warn",
      robotsRes.ok ? "Responded but looks like an HTML page, not robots.txt" : "HTTP " + (robotsRes.status || "error") + " (no robots.txt means every crawler is allowed by default)");
  }

  const agents = [];
  for (const [token, role] of AI_AGENTS) {
    if (!robots) { agents.push({ token, role, allowed: true, via: "no robots.txt" }); continue; }
    agents.push({ token, role, ...agentAccess(robots, token, path) });
  }
  const blocked = agents.filter((a) => !a.allowed);
  if (robots) {
    add("AI crawler access (path " + path + ")", blocked.length ? "warn" : "pass",
      blocked.length ? "Blocked: " + blocked.map((a) => a.token).join(", ") : "All " + agents.length + " AI agents/tokens checked are allowed");
  }

  // llms.txt
  const llmsIsText = llmsRes.ok && !looksLikeHtml(llmsRes) && llmsRes.text.trim().length > 0;
  if (llmsIsText) {
    const hasH1 = /^#\s+\S/m.test(llmsRes.text.split(/\r?\n/).find((l) => l.trim()) || "");
    const links = (llmsRes.text.match(/\]\(https?:\/\//g) || []).length;
    add("llms.txt", hasH1 ? "pass" : "warn", "HTTP " + llmsRes.status + ", " + links + " link(s)" + (hasH1 ? "" : ", but the first line is not an '# Title' heading"));
  } else {
    add("llms.txt", "warn", llmsRes.ok ? "Responded but is empty or an HTML page" : "HTTP " + (llmsRes.status || "error"));
  }

  // sitemap.xml
  let sitemapOk = sitemapRes.ok && /<(urlset|sitemapindex)\b/i.test(sitemapRes.text);
  let sitemapDetail = sitemapOk ? "HTTP " + sitemapRes.status + " at " + origin + "/sitemap.xml" : "HTTP " + (sitemapRes.status || "error") + " at " + origin + "/sitemap.xml";
  if (!sitemapOk && robots && robots.sitemaps.length) {
    const alt = await get(robots.sitemaps[0]);
    if (alt.ok && /<(urlset|sitemapindex)\b/i.test(alt.text)) {
      sitemapOk = true;
      sitemapDetail = "Found via robots.txt Sitemap: " + robots.sitemaps[0];
    } else {
      sitemapDetail += "; robots.txt lists " + robots.sitemaps[0] + " (HTTP " + (alt.status || "error") + ")";
    }
  } else if (robots && robots.sitemaps.length) {
    sitemapDetail += "; robots.txt lists " + robots.sitemaps.join(", ");
  }
  add("sitemap.xml", sitemapOk ? "pass" : "warn", sitemapDetail);

  // canonical + JSON-LD
  if (page.ok && looksLikeHtml(page)) {
    const canonical = findCanonical(page.text);
    add("Canonical tag", canonical ? "pass" : "warn", canonical ? canonical : "No <link rel=\"canonical\"> found");
    const ld = findJsonLd(page.text);
    const invalid = ld.blocks.filter((b) => !b.valid).length;
    if (!ld.blocks.length) add("JSON-LD structured data", "warn", "No <script type=\"application/ld+json\"> blocks found");
    else add("JSON-LD structured data", invalid ? "fail" : "pass", ld.blocks.length + " block(s), " + invalid + " invalid; types: " + (ld.types.join(", ") || "none"));
  } else {
    add("Canonical tag", "warn", "Page is not HTML or could not be fetched");
    add("JSON-LD structured data", "warn", "Page is not HTML or could not be fetched");
  }

  if (json) {
    console.log(JSON.stringify({ url: target.href, finalUrl: page.url, origin, checks, aiAgents: agents, robotsSitemaps: robots ? robots.sitemaps : [] }, null, 2));
  } else {
    const icon = { pass: "PASS", warn: "WARN", fail: "FAIL" };
    console.log("AEO check for " + target.href + (page.url && page.url !== target.href ? " (redirected to " + page.url + ")" : ""));
    console.log("");
    for (const c of checks) console.log("[" + icon[c.status] + "] " + c.name + ": " + c.detail);
    console.log("");
    console.log("AI agent access for " + path + ":");
    for (const a of agents) console.log("  " + (a.allowed ? "allowed" : "BLOCKED") + "  " + a.token.padEnd(18) + " " + a.role + " (" + a.via + ")");
    const fails = checks.filter((c) => c.status === "fail").length;
    const warns = checks.filter((c) => c.status === "warn").length;
    console.log("");
    console.log(checks.filter((c) => c.status === "pass").length + " passed, " + warns + " warning(s), " + fails + " failure(s).");
  }
  process.exit(checks.some((c) => c.status === "fail") ? 1 : 0);
}

main();
