import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mediaInfo } from '../src/core/media.js';

const mp: any = (state, attributes = {}) => ({ entity_id: 'media_player.wz', state, attributes });

test('media: title, artist, app; cover; only while playing or paused', () => {
  const i = mediaInfo(mp('playing', { media_title: 'So What', media_artist: 'Miles Davis', app_name: 'Spotify', entity_picture: '/api/media_player_proxy/x' }));
  assert.equal(i.text, 'So What');
  assert.equal(i.full, 'So What · Miles Davis · Spotify');
  assert.equal(i.picture, '/api/media_player_proxy/x');
  assert.equal(i.paused, false);
  assert.equal(mediaInfo(mp('paused', { source: 'TV' })).text, 'TV');
  assert.equal(mediaInfo(mp('idle', { media_title: 'x' })), undefined);
  assert.equal(mediaInfo(mp('off')), undefined);
  assert.equal(mediaInfo(<any>{ entity_id: 'sensor.x', state: 'playing', attributes: {} }), undefined);
});
