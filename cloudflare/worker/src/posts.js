import { HttpError, decodePathPart, isUuid, json, readJson } from "./http.js";
import { getSession } from "./auth.js";

const PAGE_SIZE = 9;
const MAX_BODY_BYTES = 24 * 1024;
const PUBLIC_FIELDS = "id, title, slug, subtitle, featured_image, published_at";

function slugify(value, id) {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 72);
  return slug || `post-${id.slice(0, 8)}`;
}

function postInput(input, id) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new HttpError(400, "Post details are required.");
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const subtitle = typeof input.subtitle === "string" ? input.subtitle.trim() : "";
  const body = typeof input.body === "string" ? input.body : "";
  const status = input.status === "published" ? "published" : input.status === "draft" ? "draft" : "";
  const slugText = typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
  const slug = slugText || slugify(title, id);
  const image = typeof input.featured_image === "string" ? input.featured_image.trim() : "";
  if (!title || title.length > 160) throw new HttpError(400, "Title must be between 1 and 160 characters.");
  if (subtitle.length > 240) throw new HttpError(400, "Subtitle must be 240 characters or fewer.");
  if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) throw new HttpError(413, "Article text must be 24 KB or smaller.");
  if (!status) throw new HttpError(400, "Choose draft or published status.");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug) || slug.length > 80) throw new HttpError(400, "Slug may contain lowercase letters, numbers, and hyphens.");
  if (image && !/^\/media\/[0-9a-f-]{36}\.(?:jpg|png|webp|gif)$/iu.test(image)) {
    throw new HttpError(400, "Choose a local uploaded image for the thumbnail.");
  }
  return { title, slug, subtitle, body, status, pinned: input.pinned === true ? 1 : 0, image };
}

function publicPost(row) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    subtitle: row.subtitle,
    body: row.body,
    featured_image: row.featured_image,
    published_at: row.published_at,
  };
}

async function listPublic(request, env) {
  const url = new URL(request.url);
  const rawPage = Number.parseInt(url.searchParams.get("page") || "1", 10);
  const page = Number.isFinite(rawPage) ? Math.min(Math.max(rawPage, 1), 10000) : 1;
  const offset = (page - 1) * PAGE_SIZE;
  const [pinnedResult, postsResult, countRow] = await Promise.all([
    env.DB.prepare(`SELECT ${PUBLIC_FIELDS} FROM posts WHERE status = 'published' AND pinned = 1 ORDER BY published_at DESC, id DESC LIMIT 3`).all(),
    env.DB.prepare(`SELECT ${PUBLIC_FIELDS} FROM posts WHERE status = 'published' ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`).bind(PAGE_SIZE, offset).all(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM posts WHERE status = 'published'").first(),
  ]);
  const total = Number(countRow?.total || 0);
  return json({
    pinned: pinnedResult.results || [],
    posts: postsResult.results || [],
    page,
    page_size: PAGE_SIZE,
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  });
}

async function getPublicPost(request, env, slugValue) {
  const slug = decodePathPart(slugValue);
  const row = await env.DB.prepare(
    `SELECT ${PUBLIC_FIELDS}, body FROM posts WHERE slug = ? AND status = 'published' LIMIT 1`,
  ).bind(slug).first();
  if (!row) throw new HttpError(404, "Article not found.");
  return json(publicPost(row));
}

async function listAdmin(request, env) {
  const result = await env.DB.prepare(
    "SELECT id, title, slug, subtitle, featured_image, status, pinned, published_at, updated_at FROM posts ORDER BY updated_at DESC LIMIT 200",
  ).all();
  return json({ posts: result.results || [] });
}

async function getAdminPost(request, env, idValue) {
  const id = decodePathPart(idValue);
  if (!isUuid(id)) throw new HttpError(404, "Article not found.");
  const row = await env.DB.prepare("SELECT * FROM posts WHERE id = ? LIMIT 1").bind(id).first();
  if (!row) throw new HttpError(404, "Article not found.");
  return json(row);
}

async function savePost(request, env, idValue = "") {
  const id = idValue ? decodePathPart(idValue) : crypto.randomUUID();
  if (!isUuid(id)) throw new HttpError(404, "Article not found.");
  const input = postInput(await readJson(request), id);
  const now = new Date().toISOString();
  const old = idValue ? await env.DB.prepare("SELECT id, published_at FROM posts WHERE id = ? LIMIT 1").bind(id).first() : null;
  if (idValue && !old) throw new HttpError(404, "Article not found.");
  const publishedAt = input.status === "published" ? (old?.published_at || now) : null;

  try {
    if (old) {
      await env.DB.prepare(
        "UPDATE posts SET title = ?, slug = ?, subtitle = ?, body = ?, featured_image = ?, status = ?, pinned = ?, published_at = ?, updated_at = ? WHERE id = ?",
      ).bind(input.title, input.slug, input.subtitle, input.body, input.image, input.status, input.pinned, publishedAt, now, id).run();
    } else {
      await env.DB.prepare(
        "INSERT INTO posts (id, title, slug, subtitle, body, featured_image, status, pinned, published_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(id, input.title, input.slug, input.subtitle, input.body, input.image, input.status, input.pinned, publishedAt, now, now).run();
    }
  } catch (error) {
    if (String(error?.message || "").includes("posts.slug")) throw new HttpError(409, "That slug is already in use.");
    throw error;
  }
  const saved = await env.DB.prepare("SELECT * FROM posts WHERE id = ? LIMIT 1").bind(id).first();
  return json(saved, old ? 200 : 201);
}

async function deletePost(request, env, idValue) {
  const id = decodePathPart(idValue);
  if (!isUuid(id)) throw new HttpError(404, "Article not found.");
  const result = await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id).run();
  if (!result.meta?.changes) throw new HttpError(404, "Article not found.");
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

export async function handlePosts(request, env, pathname) {
  if (pathname === "/api/posts" && request.method === "GET") return listPublic(request, env);
  if (pathname.startsWith("/api/posts/") && request.method === "GET") {
    return getPublicPost(request, env, pathname.slice("/api/posts/".length));
  }

  if (pathname === "/api/admin/posts") {
    if (request.method === "GET") {
      if (!await getSession(request, env)) throw new HttpError(401, "Sign in to continue.");
      return listAdmin(request, env);
    }
    if (request.method === "POST") {
      if (!await getSession(request, env)) throw new HttpError(401, "Sign in to continue.");
      return savePost(request, env);
    }
  }

  if (pathname.startsWith("/api/admin/posts/")) {
    const id = pathname.slice("/api/admin/posts/".length);
    if (!await getSession(request, env)) throw new HttpError(401, "Sign in to continue.");
    if (request.method === "GET") return getAdminPost(request, env, id);
    if (request.method === "PUT") return savePost(request, env, id);
    if (request.method === "DELETE") return deletePost(request, env, id);
  }

  throw new HttpError(404, "Not found.");
}
