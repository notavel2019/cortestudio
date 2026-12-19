import test from 'node:test';
import assert from 'node:assert/strict';
import { recordingName } from './recording';
test('export uses the captured container and omits unverified fps', () => {
  assert.equal(recordingName(' Vídeo de ação!', 1280, 720, 'video/mp4;codecs=vp9'), 'video-de-acao-1280x720.mp4');
  assert.equal(recordingName('🎬', 720, 1280, 'video/webm;codecs=opus'), 'video-720x1280.webm');
});
