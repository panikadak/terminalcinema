import https from "node:https";
import { CATALOG, FALLBACK_FILMS } from "./catalog.js";
import { SUPABASE_CONFIG } from "./supabase-config.js";

const FETCH_TIMEOUT_MS = 2500;
const MAX_RESPONSE_BYTES = 1024 * 1024;

function fallbackFilms() {
  return FALLBACK_FILMS.map((film) => ({ ...film }));
}

function isConfigured() {
  return Boolean(SUPABASE_CONFIG.url && SUPABASE_CONFIG.publicKey);
}

function isValidHttpUrl(input) {
  try {
    const parsed = new URL(input);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function normalizeFilm(row) {
  const label = String(row.slug ?? "").trim();
  const title = String(row.name ?? "").trim();
  const url = String(row.url ?? "").trim();

  if (!label || !title || !isValidHttpUrl(url)) {
    return null;
  }

  return {
    label,
    title,
    url
  };
}

function buildEndpoint() {
  const endpoint = new URL(`/rest/v1/${encodeURIComponent(SUPABASE_CONFIG.filmsTable)}`, SUPABASE_CONFIG.url);
  endpoint.searchParams.set("select", "slug,name,url,position");
  endpoint.searchParams.set("enabled", "eq.true");
  endpoint.searchParams.set("order", "position.asc,name.asc");
  return endpoint;
}

function requestJson(url, headers) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        headers,
        timeout: FETCH_TIMEOUT_MS
      },
      (response) => {
        let body = "";

        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;

          if (body.length > MAX_RESPONSE_BYTES) {
            request.destroy(new Error("Supabase film catalog response is too large."));
          }
        });

        response.on("end", () => {
          if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
            reject(new Error(`Supabase film catalog failed with status ${response.statusCode}`));
            return;
          }

          try {
            resolve(JSON.parse(body));
          } catch (error) {
            reject(error);
          }
        });
      }
    );

    request.on("timeout", () => {
      request.destroy(new Error("Supabase film catalog request timed out."));
    });
    request.on("error", reject);
  });
}

export async function loadFilmCatalog() {
  if (!isConfigured()) {
    return fallbackFilms();
  }

  try {
    const rows = await requestJson(buildEndpoint(), {
      apikey: SUPABASE_CONFIG.publicKey,
      Authorization: `Bearer ${SUPABASE_CONFIG.publicKey}`
    });

    if (!Array.isArray(rows)) {
      return fallbackFilms();
    }

    const films = rows.map(normalizeFilm).filter(Boolean);
    return films.length > 0 ? films : fallbackFilms();
  } catch {
    return fallbackFilms();
  }
}

export async function loadFilmByLabel(label) {
  const films = await loadFilmCatalog();
  return films.find((film) => film.label === label) ?? CATALOG[label] ?? null;
}
