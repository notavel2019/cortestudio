import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreMedia, serializeProjects } from './mediaStore';

test('demo assets and caption text survive restoration without browser storage', async () => {
  const projects = [{ clips: [{ src: '/demo.jpg' }], text: 'local-media:example' }];
  const result = await restoreMedia(projects);
  assert.equal(result.missing, false);
  assert.equal(serializeProjects(result.projects), JSON.stringify(projects));
});

test('old session URLs are flagged without discarding the edit', async () => {
  const projects = [{ clips: [{ src: 'blob:old', trimStart: 2 }] }];
  assert.deepEqual(await restoreMedia(projects), { projects, missing: true });
});
