/**
 * Daily WordPress auto-article publisher (draft by default).
 *
 * - Generates a Korean AI-trend article using OpenAI
 * - Uploads to WordPress via REST API using Application Password
 * - Avoids duplicates by checking recent posts
 *
 * Required env:
 *   - OPENAI_API_KEY
 *   - WP_BASE_URL              (e.g. https://example.com)
 *   - WP_USERNAME
 *   - WP_APP_PASSWORD          (WordPress Application Password)
 *
 * Optional env:
 *   - OPENAI_MODEL             (default: gpt-4o-mini)
 *   - WP_STATUS                (default: draft)
 *   - WP_CATEGORY_IDS          (comma-separated IDs, e.g. 12,34)
 *   - WP_TAG_NAMES             (comma-separated, e.g. AI,LLM,Productivity)
 *   - WP_AUTHOR_ID             (number)
 *   - WP_EXCERPT_MAX_CHARS     (default: 180)
 *   - WP_DUP_DAYS              (default: 30)
 */
 
const OPENAI_API_KEY = mustGetEnv("OPENAI_API_KEY");
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
 
const WP_BASE_URL = mustGetEnv("WP_BASE_URL").replace(/\/+$/, "");
const WP_USERNAME = mustGetEnv("WP_USERNAME");
const WP_APP_PASSWORD = mustGetEnv("WP_APP_PASSWORD");
 
const WP_STATUS = process.env.WP_STATUS || "draft";
const WP_CATEGORY_IDS = parseCsvInts(process.env.WP_CATEGORY_IDS);
const WP_TAG_NAMES = parseCsvStrings(process.env.WP_TAG_NAMES);
const WP_AUTHOR_ID = parseOptionalInt(process.env.WP_AUTHOR_ID);
 
const WP_EXCERPT_MAX_CHARS = parseOptionalInt(process.env.WP_EXCERPT_MAX_CHARS) ?? 180;
const WP_DUP_DAYS = parseOptionalInt(process.env.WP_DUP_DAYS) ?? 30;
 
const WP_API_BASE = `${WP_BASE_URL}/wp-json/wp/v2`;
 
function mustGetEnv(key) {
  const v = process.env[key];
  if (!v) throw new Error(`Missing required env: ${key}`);
  return v;
}
 
function parseCsvStrings(v) {
  if (!v) return [];
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
 
function parseCsvInts(v) {
  if (!v) return [];
  const arr = parseCsvStrings(v)
    .map((s) => Number.parseInt(s, 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  return Array.from(new Set(arr));
}
 
function parseOptionalInt(v) {
  if (!v) return null;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
}
 
function basicAuthHeader(user, appPassword) {
  const token = Buffer.from(`${user}:${appPassword}`, "utf8").toString("base64");
  return `Basic ${token}`;
}
 
async function wpFetch(path, { method = "GET", query, body } = {}) {
  const url = new URL(`${WP_API_BASE}${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === "") continue;
      url.searchParams.set(k, String(v));
    }
  }
 
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: basicAuthHeader(WP_USERNAME, WP_APP_PASSWORD),
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "my-todo/wp-auto-article",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
 
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
 
  if (!res.ok) {
    const msg = typeof json === "object" && json && json.message ? json.message : text;
    throw new Error(`WP API error ${res.status} ${res.statusText}: ${msg}`);
  }
 
  return json;
}
 
async function openaiChat({ system, user }) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0.2,
      max_tokens: 1200,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
 
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      json?.error?.message ||
      json?.message ||
      `OpenAI API error ${res.status} ${res.statusText}`;
    throw new Error(msg);
  }
 
  const content = json?.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenAI returned empty content");
  return content;
}
 
function daysAgoIso(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString();
}
 
function stripHtml(html) {
  return String(html)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
 
function truncate(str, max) {
  const s = String(str);
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - 1)).trimEnd() + "…";
}
 
function preview(text, max = 220) {
  return String(text)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function stripCodeFences(text) {
  // Remove markdown code fences: ```json ... ```
  return String(text).replace(/```(?:json)?\s*([\s\S]*?)\s*```/gi, "$1").trim();
}

function safeJsonParseOrNull(text, kind = "auto") {
  const raw = stripCodeFences(text);
  const t = String(raw).trim();

  const tryParse = (candidate) => {
    try {
      return JSON.parse(candidate);
    } catch {
      return null;
    }
  };

  // 1) Try full string first
  const full = tryParse(t);
  if (full !== null) {
    if (kind === "array") return Array.isArray(full) ? full : null;
    if (kind === "object") return Array.isArray(full) ? null : full;
    return full;
  }

  // 2) Try array extraction
  if (kind === "auto" || kind === "array") {
    const start = t.indexOf("[");
    const end = t.lastIndexOf("]");
    if (start !== -1 && end !== -1 && end > start) {
      const sub = t.slice(start, end + 1);
      const parsed = tryParse(sub);
      if (Array.isArray(parsed)) return parsed;
    }
  }

  // 3) Try object extraction
  if (kind === "auto" || kind === "object") {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      const sub = t.slice(start, end + 1);
      const parsed = tryParse(sub);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    }
  }

  return null;
}
 
async function pickTopicAvoidingDupes() {
  const system =
    "너는 한국어 테크 블로그의 편집장이다. 과장/클릭베이트를 금지하고, 확인 불가한 사실은 단정하지 않는다.";
  const user =
    "요즘 검색량과 이슈가 많은 'AI' 관련 아티클 주제 12개를 제안해줘. " +
    "각 항목은 짧은 제목 형태로. 출력은 반드시 JSON 배열로만 출력해. 예: [\"제목1\", \"제목2\"]. " +
    "코드펜스(```) 금지, 다른 설명 금지.";
 
  const raw = await openaiChat({ system, user });
  const arr = safeJsonParseOrNull(raw, "array");
  const topics = Array.isArray(arr) ? arr.map((s) => String(s).trim()).filter(Boolean) : [];
  if (topics.length === 0) {
    throw new Error(`Failed to parse topic list from OpenAI. Output preview: ${preview(raw, 260)}`);
  }
 
  const sinceIso = daysAgoIso(WP_DUP_DAYS);
  const recent = await wpFetch("/posts", {
    query: { per_page: 100, order: "desc", orderby: "date", after: sinceIso, _fields: "title" },
  });
  const recentTitles = new Set(
    Array.isArray(recent)
      ? recent
          .map((p) => stripHtml(p?.title?.rendered || ""))
          .map((t) => t.toLowerCase())
          .filter(Boolean)
      : []
  );
 
  for (const t of topics) {
    const key = t.toLowerCase();
    if (!recentTitles.has(key)) return t;
  }
 
  // Fallback: first topic if all collide (still better than failing silently)
  return topics[0];
}
 
async function generateArticle(topic) {
  const system =
    "너는 한국어 테크 블로그의 전문 작성자다. " +
    "사실 확인이 불가능한 구체적 수치/출처/실존 인물/기업/사례는 만들지 않는다. " +
    "문체는 '읽는 맛'이 나게: 친근하고 가볍게(약간의 위트 허용), 문장 리듬을 다양하게, 도입은 훅으로 시작한다. " +
    "단, 클릭베이트/과장/공격적 표현/근거없는 단정은 금지. 표절 금지. 마크다운으로 작성한다.";
 
  const user =
    `주제: "${topic}"\n\n` +
    "아래 형식을 정확히 지켜서 출력해. (JSON만 출력)\n" +
    "{\n" +
    '  "title": "제목",\n' +
    '  "slug": "영문-소문자-하이픈-슬러그",\n' +
    '  "excerpt": "180자 내 요약",\n' +
    '  "content_markdown": "마크다운 본문"\n' +
    "}\n\n" +
    "본문 요구사항:\n" +
    "- 길이: 900~1400자\n" +
    "- 구성: 문제 제기(도입 훅 포함) → 핵심 개념 3~5개(각 개념은 2~3문장으로 '왜'를 풀어주기) → 실무 팁 3개(각 팁은 '상황-대안-결과 느낌'으로) → 체크리스트(불릿) → 마무리(짧은 오늘의 한 줄)\n" +
    "- 도입 훅: 첫 2~3문장 안에 '독자에게 말을 거는 질문 1개' + '가벼운 비유/상황'을 넣어라.\n" +
    "- 위트: 공격적 농담 금지. 대신 '현업에서 자주 겪는 장면'을 유머처럼 1회만 스친다.\n" +
    "- 금지: 코드펜스(```) 금지, 다른 설명 금지. JSON 외 텍스트 금지.\n" +
    "- 안전: 수치/통계/특정 출처를 꾸며내지 말 것. 대신 일반화된 표현('~하는 경우가 많다', '~면 보통 도움이 된다')을 써라.\n" +
    "- 특정 제품/회사를 과도하게 홍보하지 말 것\n" +
    "- 최종 본문은 마크다운으로만 작성하라.";
 
  const raw = await openaiChat({ system, user });
  const obj = safeJsonParseOrNull(raw, "object");
  if (!obj || typeof obj !== "object") {
    throw new Error(`Failed to parse article JSON from OpenAI. Output preview: ${preview(raw, 260)}`);
  }
 
  const title = String(obj.title || "").trim();
  const slug = String(obj.slug || "").trim();
  const excerpt = String(obj.excerpt || "").trim();
  const contentMarkdown = String(obj.content_markdown || "").trim();
 
  if (!title || !contentMarkdown) throw new Error("Article JSON missing title/content_markdown");
  return {
    title,
    slug: slug || undefined,
    excerpt: truncate(excerpt || stripHtml(contentMarkdown), WP_EXCERPT_MAX_CHARS),
    contentMarkdown,
  };
}
 
function markdownToHtml(md) {
  // Minimal safe conversion (keeps maintenance low). WordPress can render basic HTML.
  // We intentionally avoid full markdown parsing dependencies for portability.
  const esc = (s) =>
    String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
 
  const lines = String(md).split(/\r?\n/);
  const html = [];
  let inList = false;
 
  const flushList = () => {
    if (inList) {
      html.push("</ul>");
      inList = false;
    }
  };
 
  for (const line of lines) {
    const l = line.trimEnd();
    if (!l.trim()) {
      flushList();
      continue;
    }
 
    const h = l.match(/^(#{1,3})\s+(.+)$/);
    if (h) {
      flushList();
      const level = h[1].length;
      html.push(`<h${level}>${esc(h[2].trim())}</h${level}>`);
      continue;
    }
 
    const li = l.match(/^-\s+(.+)$/);
    if (li) {
      if (!inList) {
        html.push("<ul>");
        inList = true;
      }
      html.push(`<li>${esc(li[1].trim())}</li>`);
      continue;
    }
 
    flushList();
    // Very lightweight emphasis handling
    const p = esc(l)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>");
    html.push(`<p>${p}</p>`);
  }
 
  flushList();
  return html.join("\n");
}
 
async function ensureTags(tagNames) {
  if (!tagNames || tagNames.length === 0) return [];
 
  const tagIds = [];
  for (const name of tagNames) {
    const existing = await wpFetch("/tags", { query: { search: name, per_page: 100 } });
    const exact =
      Array.isArray(existing) &&
      existing.find((t) => String(t?.name || "").toLowerCase() === name.toLowerCase());
 
    if (exact?.id) {
      tagIds.push(exact.id);
      continue;
    }
 
    const created = await wpFetch("/tags", { method: "POST", body: { name } });
    if (created?.id) tagIds.push(created.id);
  }
 
  return Array.from(new Set(tagIds));
}
 
async function main() {
  const topic = await pickTopicAvoidingDupes();
  const article = await generateArticle(topic);
 
  // Extra de-dupe by title (WordPress search can be fuzzy, so we do both)
  const search = await wpFetch("/posts", { query: { search: article.title, per_page: 5, _fields: "title" } });
  const exists =
    Array.isArray(search) &&
    search.some((p) => stripHtml(p?.title?.rendered || "").toLowerCase() === article.title.toLowerCase());
  if (exists) throw new Error(`Duplicate title detected in WordPress: ${article.title}`);
 
  const tagIds = await ensureTags(WP_TAG_NAMES);
 
  const payload = {
    status: WP_STATUS,
    title: article.title,
    content: markdownToHtml(article.contentMarkdown),
    excerpt: article.excerpt,
    categories: WP_CATEGORY_IDS.length ? WP_CATEGORY_IDS : undefined,
    tags: tagIds.length ? tagIds : undefined,
    author: WP_AUTHOR_ID ?? undefined,
    slug: article.slug,
  };
 
  const created = await wpFetch("/posts", { method: "POST", body: payload });
  const url = created?.link || created?.guid?.rendered || "(no link)";
 
  console.log(JSON.stringify({ ok: true, topic, postId: created?.id, status: created?.status, link: url }, null, 2));
}
 
main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: String(err?.message || err) }, null, 2));
  process.exitCode = 1;
});
