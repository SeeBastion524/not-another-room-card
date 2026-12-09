import { AnotherRoomCard, ROOM_CARD_TAG } from './cards/room-card.js';
import { DEVICE_CARD_TAG, NotAnotherDeviceCard } from './cards/device-card.js';

if (!customElements.get(ROOM_CARD_TAG)) {
  customElements.define(ROOM_CARD_TAG, AnotherRoomCard);
}

if (!customElements.get(DEVICE_CARD_TAG)) {
  customElements.define(DEVICE_CARD_TAG, NotAnotherDeviceCard);
}

window.customCards = window.customCards ?? [];
if (!window.customCards.some((c) => c.type === ROOM_CARD_TAG)) {
  window.customCards.push({
    type: ROOM_CARD_TAG,
    name: 'Not Another Room Card',
    description: 'Quiet by default, smart on demand – rooms at a glance, problems when they matter.',
    preview: false,
  });
}
if (!window.customCards.some((c) => c.type === DEVICE_CARD_TAG)) {
  window.customCards.push({
    type: DEVICE_CARD_TAG,
    name: 'Not Another Device Card',
    description: 'One device in the room-card look – its main values, model and firmware, health on the back.',
    preview: false,
  });
}

console.info(
  `%c NOT ANOTHER ROOM CARD %c v${__VERSION__} `,
  'color: white; background: #7aa2be; font-weight: 600;',
  'color: #7aa2be; background: transparent;',
);
