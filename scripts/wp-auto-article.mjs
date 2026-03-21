/**
 * Daily WordPress auto-article publisher (draft by default).
 *
 * - Generates a Korean article (AI 일상·툴 비교·재미 활용 톤) using OpenAI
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
      max_tokens: 1800,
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
    "너는 한국어 라이프스타일·테크 크리에이터 채널의 기획자다. " +
    "과장/클릭베이트 금지, 확인 불가한 사실은 단정하지 않는다.";
  const user =
    "시리즈 컨셉은 'AI 시대를 사는 요즘 사람의 이야기'다. " +
    "아래에 해당하는 짧은 제목 형태의 아티클 주제를 12개 제안해줘: " +
    "① AI 툴/앱을 비교하거나 선택 기준을 잡는 내용 ② AI로 할 수 있는 재미·창작·취미·일상 밈 같은 '즐길 거리' ③ 유튜브에서 흔히 보는 '쉬운 설명+예시' 느낌의 실용 팁. " +
    "금지: AI 윤리·규제·정책·철학처럼 무겁거나 논쟁적인 주제, 특정 인물/채널/기업 실명으로 사건을 단정하는 제목. " +
    "출력은 반드시 JSON 배열로만. 예: [\"제목1\", \"제목2\"]. " +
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
    "너는 한국어로 글을 쓰는 '유튜브 인플루언서' 톤의 크리에이터다. 시리즈는 'AI 시대를 사는 요즘 사람의 이야기'. " +
    "말하는 듯이 쉽게, 예시를 들어 설명하고, 짧은 호흡으로 리듬을 만든다. " +
    "사실 확인이 불가능한 구체적 수치/조회수/랭킹/실존 채널명·인물·기업 사례는 만들지 않는다. " +
    "유명 형식은 '유튜브에서 자주 보는 류(비교, 꿀팁, 챌린지, Before/After 느낌)'처럼 일반적으로만 언급한다. " +
    "클릭베이트/과장/공격/근거 없는 단정 금지. 표절 금지. 마크다운으로 작성한다.";
 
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
    "- 톤: 친근한 1인칭/대화체를 섞되 과하지 않게. '오늘은 이런 거 해봤어?' 같은 가벼운 훅으로 시작.\n" +
    "- 구성(제목에 맞게 유연히): 도입 훅 → AI 툴/방식 비교 포인트 2~4개(각각 '언제 유리한지'를 쉬운 말로) → 재미·창작·일상에 쓸 만한 활용 예시 2~3개(상황-시도-느낌) → 바로 써먹는 팁 2~3개 → 체크리스트(불릿) → 마무리 한 줄(오늘의 결론)\n" +
    "- 비교: 특정 브랜드를 '최고'라고 단정하지 말고, 용도/입문 난이도/속도/창의성 같은 관점으로 나눠 설명.\n" +
    "- 재미: 공격적 농담 금지. '집에서 해볼 만한 장난/실험/취미' 류의 가벼운 장면을 1회 정도만 스칠 수 있음.\n" +
    "- 금지 주제: AI 윤리·규제·정책·철학처럼 무겁거나 논쟁만 키우는 전개는 피할 것.\n" +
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
