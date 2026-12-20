import { fileDuration, repairLegacyClip } from './videoDuration';
import type { VideoProject } from './types';
// Project JSON holds stable local keys. Blob URLs only live in the current page.
const keys = new Map<string, string>();
const prefix = 'local-media:';
let database: Promise<IDBDatabase> | undefined;

function openStore() {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('cortestudio-media', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.catch(() => { database = undefined; });
  }
  return database;
}

export async function importMedia(file: File) {
  const db = await openStore();
  const key = prefix + crypto.randomUUID();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.objectStore('files').add(file, key);
  });
  return makeUrl(file, key);
}

const webmSources = new Map<string, Blob>();
const prepared = new Map<string,Promise<string>>();

export function prepareForEditing(src:string):Promise<string> {
  const file = webmSources.get(src);
  const key = keys.get(src);
  if (!file || !key) return Promise.resolve(src);
  const pending = prepared.get(src);
  if (pending) return pending;
  const task = import('./seekableVideo').then(async ({indexWebM})=>{
    const indexed = await indexWebM(file);
    if (indexed === file) return src;
    const url = URL.createObjectURL(indexed);
    keys.set(url,key);
    return url;
  }).catch(()=>src);
  prepared.set(src,task);
  return task;
}

function makeUrl(file: Blob, key: string) {
  const url = URL.createObjectURL(file);
  if (/^video\/webm/i.test(file.type) || (file instanceof File && /\.webm$/i.test(file.name))) {
    webmSources.set(url,file);
  }
  keys.set(url, key);
  return url;
}

export function serializeProjects(projects: unknown) {
  return JSON.stringify(projects, (field, value) =>
    field === 'src' ? keys.get(value) ?? value : value);
}

export async function restoreMedia<T>(projects: T) {
  const checks = new Set<string>();
  const durations = new Map<string,number>();
  if (Array.isArray(projects)) {
    for (const project of projects as VideoProject[]) {
      for (const clip of project.clips ?? []) {
        if (clip.kind === 'video' && clip.sourceDuration === 6 && clip.src?.startsWith(prefix)) checks.add(clip.src);
      }
    }
  }
  const sources = new Set<string>();
  JSON.stringify(projects, (field, value) => {
    if (field === 'src' && typeof value === 'string') sources.add(value);
    return value;
  });
  const urls = new Map<string, string>();
  let missing = false;
  await Promise.all([...sources].map(async key => {
    if (key.startsWith('blob:')) {
      missing = true;
      return;
    }
    if (!key.startsWith(prefix)) return;
    const db = await openStore();
    const file = await new Promise<Blob | undefined>((resolve, reject) => {
      const request = db.transaction('files').objectStore('files').get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (file) {
      const url=makeUrl(file,key);
      urls.set(key,url);
      if (checks.has(key)) {
        const duration=await fileDuration(file);
        if (duration) durations.set(url,duration);
      }
    }
    else missing = true;
  }));
  const restored: T = JSON.parse(JSON.stringify(projects), (field, value) =>
    field === 'src' ? urls.get(value) ?? value : value);
  if (durations.size && Array.isArray(restored)) {
    for (const project of restored as VideoProject[]) {
      if (project.clips) project.clips=project.clips.map(clip=>repairLegacyClip(clip,durations.get(clip.src) ?? null));
    }
  }
  return { projects: restored, missing };
}
