import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { robotsTxt } from "../../engine/lib/robots.js";

const base = "https://example.org";

describe("robotsTxt", () => {
  test("search is allowed and the sitemap is announced", () => {
    assert.equal(
      robotsTxt({ base, allowAiTraining: true }),
      "User-agent: *\nAllow: /\n\nSitemap: https://example.org/sitemap.xml\n",
    );
  });

  test("without allowAiTraining, the training crawlers are refused", () => {
    const text = robotsTxt({ base, allowAiTraining: false });
    assert.match(text, /^User-agent: GPTBot\n/);
    assert.match(text, /User-agent: ClaudeBot\n/);
    assert.match(text, /Disallow: \/\n\nUser-agent: \*\nAllow: \/\n/);
  });

  test("without allowAiTraining, the crawlers that search for a person stay allowed", () => {
    const text = robotsTxt({ base, allowAiTraining: false });
    for (const bot of ["OAI-SearchBot", "ChatGPT-User", "Claude-User", "Googlebot"])
      assert.doesNotMatch(text, new RegExp(`User-agent: ${bot}\\n`));
  });
});
