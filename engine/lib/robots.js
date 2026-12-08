/* robots.js — robots.txt: who may read the site, and where its pages are.
 *
 * Search, yes; training, as site.json says ("allowAiTraining").
 * The crawlers below collect pages to train models, and each has a sibling
 * that searches or fetches on a person's behalf, left free: GPTBot is
 * refused, OAI-SearchBot and ChatGPT-User are not; ClaudeBot is refused,
 * Claude-SearchBot and Claude-User are not; Google-Extended and
 * Applebot-Extended are tokens that only govern training, Googlebot and
 * Applebot keep indexing. robots.txt is a request, not a lock: the
 * crawlers that honour it are the ones named here.
 */

const TRAINING_CRAWLERS = [
  "GPTBot", // OpenAI
  "ClaudeBot", // Anthropic
  "anthropic-ai", // Anthropic, older name
  "Google-Extended", // Google: Gemini training, not Search
  "Applebot-Extended", // Apple: training, not Siri / Spotlight
  "Meta-ExternalAgent", // Meta
  "CCBot", // Common Crawl, the corpus most models start from
  "Bytespider", // ByteDance
  "cohere-training-data-crawler", // Cohere
  "AI2Bot", // Allen Institute for AI
];

function robotsTxt({ base, allowAiTraining }) {
  const training = allowAiTraining
    ? ""
    : `${TRAINING_CRAWLERS.map((bot) => `User-agent: ${bot}`).join("\n")}\nDisallow: /\n\n`;
  return `${training}User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`;
}

export { robotsTxt };
