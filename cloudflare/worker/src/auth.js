import { HttpError, json, readJson } from "./http.js";

const encoder = new TextEncoder();
const SESSION_SECONDS = 60 * 60 * 24 * 30;

function base64url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return base64url(new Uint8Array(digest));
}

function equalDigest(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i += 1) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

function cookieName(request) {
  return new URL(request.url).protocol === "https:" ? "__Host-portfolio_session" : "portfolio_session";
}

function readCookie(request, expectedName) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== expectedName) continue;
    return part.slice(separator + 1).trim();
  }
  return "";
}

function cookieValue(request, token, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${cookieName(request)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export async function getSession(request, env) {
  const token = readCookie(request, cookieName(request));
  if (!token || token.length > 64) return null;
  const tokenHash = await sha256(token);
  const session = await env.DB.prepare(
    "SELECT sessions.email FROM sessions JOIN admin_users ON admin_users.email = sessions.email WHERE sessions.token_hash = ? AND sessions.expires_at > ? LIMIT 1",
  ).bind(tokenHash, Math.floor(Date.now() / 1000)).first();
  return session || null;
}

export async function handleAuth(request, env, pathname) {
  if (pathname === "/api/admin/login" && request.method === "POST") {
    const input = await readJson(request, 2 * 1024);
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const password = typeof input.password === "string" ? input.password : "";
    if (!email || email.length > 254 || !password || password.length > 80) {
      return json({ error: "Email or password is incorrect." }, 401);
    }
    const admin = await env.DB.prepare(
      "SELECT email, credential_hash FROM admin_users WHERE email = ? LIMIT 1",
    ).bind(email).first();
    const providedHash = await sha256(password);
    if (!admin || !equalDigest(providedHash, admin.credential_hash)) {
      return json({ error: "Email or password is incorrect." }, 401);
    }

    const token = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
    await env.DB.prepare(
      "INSERT INTO sessions (token_hash, email, expires_at, created_at) VALUES (?, ?, ?, ?)",
    ).bind(await sha256(token), email, expiresAt, new Date().toISOString()).run();
    return json({ authenticated: true, email }, 200, {
      "Set-Cookie": cookieValue(request, token, SESSION_SECONDS),
    });
  }

  if (pathname === "/api/admin/logout" && request.method === "POST") {
    const token = readCookie(request, cookieName(request));
    if (token) {
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
    }
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store", "Set-Cookie": cookieValue(request, "", 0) },
    });
  }

  if (pathname === "/api/admin/session" && request.method === "GET") {
    const session = await getSession(request, env);
    return session ? json({ authenticated: true, email: session.email }) : json({ authenticated: false }, 401);
  }

  throw new HttpError(404, "Not found.");
}
