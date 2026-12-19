import { serializeProjects } from './mediaStore';
import { createDemoProject } from './presets';
import { VideoProject } from './types';

const STORAGE_KEY = 'cortestudio_projects_v1';

export function loadProjects(): VideoProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const demo = createDemoProject();
      saveProjects([demo]);
      return [demo];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      const demo = createDemoProject();
      saveProjects([demo]);
      return [demo];
    }
    return parsed as VideoProject[];
  } catch {
    return [createDemoProject()];
  }
}

export function saveProjects(projects: VideoProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, serializeProjects(projects));
  } catch {
    queueMicrotask(() => window.dispatchEvent(new Event('studio-save-error')));
  }
}

export function upsertProject(projects: VideoProject[], updated: VideoProject): VideoProject[] {
  const stamped: VideoProject = { ...updated, updatedAt: Date.now() };
  const exists = projects.some((p) => p.id === stamped.id);
  const next = exists
    ? projects.map((p) => (p.id === stamped.id ? stamped : p))
    : [stamped, ...projects];
  saveProjects(next);
  return next;
}

export function deleteProjectById(projects: VideoProject[], id: string): VideoProject[] {
  const next = projects.filter((p) => p.id !== id);
  saveProjects(next);
  return next;
}

export function generateUid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
