// Export for a fixture / bug report: paste into the browser console (F12) on an open Home Assistant page
// (desktop browser, not the companion app; Chrome asks to type "allow pasting" first).
// Downloads ha-export-roh.json with areas, devices, entities and states. Skipped: people, zones, cameras, voice
// services and everything with password/token in its id; entity pictures, access tokens and coordinates removed.
// IP and MAC addresses are still in the raw file – anonymise it (scripts/anonymize-fixture.mjs) before sharing.
(() => {
  const hass = document.querySelector('home-assistant').hass;
  const skip = /^(person|zone|camera|tts|stt|conversation|wake_word|assist_satellite)\.|pass(wort|word)|wpa|token|secret/i;
  const drop = ['entity_picture', 'access_token', 'latitude', 'longitude', 'gps_accuracy'];
  const states = {};
  for (const [id, s] of Object.entries(hass.states)) {
    if (skip.test(id)) continue;
    const attributes = { ...s.attributes };
    drop.forEach((k) => delete attributes[k]);
    states[id] = { state: s.state, attributes, last_changed: s.last_changed, last_updated: s.last_updated, last_reported: s.last_reported };
  }
  const data = {
    meta: { name: 'export', source: 'export', ha: hass.config.version, now: new Date().toISOString() },
    areas: hass.areas, devices: hass.devices, entities: hass.entities, states,
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  a.download = 'ha-export-roh.json';
  a.click();
})();
