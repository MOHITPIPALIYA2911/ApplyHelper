import { useEffect, useState, useSyncExternalStore } from 'react';
import { api, fileUrl } from './api.js';

// Keeps what the server returned for each GET path, so pages open at once and refresh in the background.
// base: last known server data. patches: changes still being saved. view: base with the patches applied.
const entries = new Map();
const listeners = new Set();
const blobUrls = new Map();
let saving = 0;

// Forms whose save failed, so they can be reopened with what was typed.
export const drafts = new Map();

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

function entry(path) {
  if (!entries.has(path)) {
    entries.set(path, { base: undefined, view: undefined, patches: [], version: 0, loading: null, queue: Promise.resolve() });
  }
  return entries.get(path);
}

function publish(e) {
  e.view = e.base === undefined ? undefined : e.patches.reduce((data, patch) => patch(data), e.base);
  listeners.forEach((fn) => fn());
}

export const peek = (path) => entry(path).view;

export function refresh(path) {
  const e = entry(path);
  e.loading ??= (async () => {
    try {
      let version;
      let data;
      // Ask again if something was saved meanwhile, because the answer may be older than that save.
      do {
        version = e.version;
        data = await api(path);
      } while (version !== e.version);
      e.base = data;
      publish(e);
    } finally {
      e.loading = null;
    }
  })();
  return e.loading;
}

export const preload = () => ['/profile', '/files', '/companies', '/announcements'].forEach((p) => refresh(p).catch(() => {}));

// Applies a change the server has already confirmed.
export function commit(path, change) {
  const e = entry(path);
  e.version++;
  if (e.base !== undefined) e.base = change(e.base);
  publish(e);
}

// Shows `optimistic` at once and saves in the background, one save at a time per path.
// `done` builds the final data from the server's answer. On failure the change disappears and the promise rejects.
export function mutate(path, { optimistic, send, done = optimistic }) {
  const e = entry(path);
  e.patches = [...e.patches, optimistic];
  saving++;
  publish(e);
  const result = e.queue.then(async () => {
    try {
      const res = await send();
      e.version++;
      if (e.base !== undefined) e.base = done(e.base, res);
      return res;
    } finally {
      e.patches = e.patches.filter((p) => p !== optimistic);
      saving--;
      publish(e);
    }
  });
  e.queue = result.catch(() => {});
  return result;
}

export const allSaved = () => Promise.all([...entries.values()].map((e) => e.queue));

export function clearCache() {
  entries.clear();
  blobUrls.forEach((p) => p.then((url) => url && URL.revokeObjectURL(url)));
  blobUrls.clear();
}

export function useCached(path) {
  const data = useSyncExternalStore(subscribe, () => entry(path).view);
  const [error, setError] = useState('');
  useEffect(() => {
    refresh(path).catch((e) => setError(e.message));
  }, [path]);
  return { data, error: data ? '' : error };
}

// Local address of a document, downloaded once.
export function blobUrl(file) {
  if (!blobUrls.has(file.id)) {
    const url = fetch(fileUrl(file.id), { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('Download failed'))))
      .then((b) => URL.createObjectURL(new File([b], file.filename, { type: file.mime })))
      .catch(() => {
        blobUrls.delete(file.id);
        return null;
      });
    blobUrls.set(file.id, url);
  }
  return blobUrls.get(file.id);
}

window.addEventListener('beforeunload', (e) => {
  if (saving > 0) e.preventDefault();
});
