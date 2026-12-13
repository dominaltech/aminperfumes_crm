"use client";

import { getCrmTokens } from "@/lib/api";

export const CRM_MEDIA_CACHE_NAME = "amin-crm-pwa-v5";
const IDB_NAME = "amin_crm_media_idb";
const IDB_STORE = "media";
const IV_KEY = "amin_crm_media_iv_v1";
const CV_KEY = "amin_crm_catalog_cv_v1";
const URLS_KEY = "amin_crm_media_urls_v1";

interface VersionResponse {
  iv: string;
  cv: string;
  u: boolean;
  urls?: string[];
}

interface IdbMediaEntry {
  url: string;
  blob: Blob;
  contentType: string;
  updatedAt: number;
}

function openCrmMediaIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "url" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbGet(db: IDBDatabase, url: string): Promise<IdbMediaEntry | undefined> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(url);
      req.onsuccess = () => resolve(req.result as IdbMediaEntry | undefined);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

function idbPut(db: IDBDatabase, entry: IdbMediaEntry): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function idbKeys(db: IDBDatabase): Promise<string[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getAllKeys();
      req.onsuccess = () => resolve((req.result as string[]) || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function idbDelete(db: IDBDatabase, url: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(url);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Keeps CRM product images cached in IndexedDB + CacheStorage (0ms repeat reads),
 * while checking /api/catalog/version for new or replaced images from Admin/Manager.
 */
export async function syncCrmMediaCache(fallbackUrls: string[] = []): Promise<{
  catalogChanged: boolean;
  imagesUpdated: boolean;
}> {
  if (typeof window === "undefined") {
    return { catalogChanged: false, imagesUpdated: false };
  }

  const { accessToken } = getCrmTokens();
  const savedIv = localStorage.getItem(IV_KEY) || "";
  const savedCv = localStorage.getItem(CV_KEY) || "";
  let savedUrls: string[] = [];
  try {
    savedUrls = JSON.parse(localStorage.getItem(URLS_KEY) || "[]") as string[];
  } catch {
    savedUrls = [];
  }

  let versionData: VersionResponse | null = null;
  if (accessToken && navigator.onLine) {
    try {
      const res = await fetch(
        `/api/catalog/version?iv=${encodeURIComponent(savedIv)}`,
        {
          cache: "no-store",
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (res.ok) {
        versionData = (await res.json()) as VersionResponse;
      }
    } catch {
      // Offline — keep working from local IndexedDB/CacheStorage
    }
  }

  const catalogChanged = Boolean(
    versionData && savedCv && versionData.cv !== savedCv
  );
  const imagesUpdated = Boolean(versionData && !versionData.u);

  const targetUrls = Array.from(
    new Set([
      ...(versionData?.urls && versionData.urls.length > 0
        ? versionData.urls
        : savedUrls),
      ...fallbackUrls,
    ])
  ).filter((u) => u && (u.startsWith("http") || u.startsWith("/images/")));

  const db = await openCrmMediaIdb();

  if ("caches" in window && targetUrls.length > 0) {
    try {
      const cache = await caches.open(CRM_MEDIA_CACHE_NAME);

      if (imagesUpdated) {
        const activeSet = new Set(targetUrls);
        const existingReqs = await cache.keys();
        await Promise.all(
          existingReqs
            .filter(
              (req) =>
                (req.url.includes("/amin-media/") ||
                  req.url.includes("/images/")) &&
                !activeSet.has(req.url) &&
                !activeSet.has(new URL(req.url).pathname)
            )
            .map((req) => cache.delete(req))
        );
        if (db) {
          const allKeys = await idbKeys(db);
          await Promise.all(
            allKeys
              .filter((k) => !activeSet.has(k))
              .map((k) => idbDelete(db, k))
          );
        }
      }

      const toFetch: string[] = [];
      for (const u of targetUrls) {
        const matched = await cache.match(u);
        if (matched) continue;

        if (db) {
          const fromIdb = await idbGet(db, u);
          if (fromIdb?.blob) {
            await cache.put(
              u,
              new Response(fromIdb.blob, {
                status: 200,
                headers: {
                  "Content-Type": fromIdb.contentType || "image/webp",
                  "Cache-Control": "public, max-age=31536000, immutable",
                },
              })
            );
            continue;
          }
        }
        toFetch.push(u);
      }

      if (toFetch.length > 0 && navigator.onLine) {
        const concurrency = 4;
        for (let i = 0; i < toFetch.length; i += concurrency) {
          const batch = toFetch.slice(i, i + concurrency);
          await Promise.all(
            batch.map(async (u) => {
              try {
                const mode: RequestMode = u.startsWith("http")
                  ? "cors"
                  : "same-origin";
                const resp = await fetch(u, {
                  mode,
                  cache: imagesUpdated ? "reload" : "default",
                });
                if (resp.ok || resp.type === "opaque") {
                  await cache.put(u, resp.clone());
                  if (db && resp.ok) {
                    const blob = await resp.blob();
                    await idbPut(db, {
                      url: u,
                      blob,
                      contentType:
                        resp.headers.get("Content-Type") ||
                        blob.type ||
                        "image/webp",
                      updatedAt: Date.now(),
                    });
                  }
                }
              } catch {
                // Ignore individual network hiccup
              }
            })
          );
        }
      }
    } catch {
      // Ignore storage quota / private mode edge cases
    }
  }

  if (db) {
    try {
      db.close();
    } catch {
      // ignore
    }
  }

  if (versionData) {
    localStorage.setItem(IV_KEY, versionData.iv);
    localStorage.setItem(CV_KEY, versionData.cv);
    if (versionData.urls) {
      localStorage.setItem(URLS_KEY, JSON.stringify(versionData.urls));
    }
  }

  return { catalogChanged, imagesUpdated };
}

