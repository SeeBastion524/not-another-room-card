import { AnotherRoomCard, ROOM_CARD_TAG } from './cards/room-card.js';
import { DEVICE_CARD_TAG, NotAnotherDeviceCard } from './cards/device-card.js';
import { INCIDENT_CARD_TAG, NotAnotherIncidentCard } from './cards/incident-card.js';
import { INCIDENT_BADGE_TAG, NotAnotherIncidentBadge } from './cards/incident-badge.js';

if (!customElements.get(ROOM_CARD_TAG)) {
  customElements.define(ROOM_CARD_TAG, AnotherRoomCard);
}

if (!customElements.get(DEVICE_CARD_TAG)) {
  customElements.define(DEVICE_CARD_TAG, NotAnotherDeviceCard);
}

if (!customElements.get(INCIDENT_CARD_TAG)) {
  customElements.define(INCIDENT_CARD_TAG, NotAnotherIncidentCard);
}

if (!customElements.get(INCIDENT_BADGE_TAG)) {
  customElements.define(INCIDENT_BADGE_TAG, NotAnotherIncidentBadge);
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
if (!window.customCards.some((c) => c.type === INCIDENT_CARD_TAG)) {
  window.customCards.push({
    type: INCIDENT_CARD_TAG,
    name: 'Not Another Incident Card',
    description: 'What needs attention in the house – now, on a day, in the last week. Asks the room and device cards of the dashboard.',
    preview: false,
  });
}
window.customBadges = window.customBadges ?? [];
if (!window.customBadges.some((b) => b.type === INCIDENT_BADGE_TAG)) {
  window.customBadges.push({
    type: INCIDENT_BADGE_TAG,
    name: 'Not Another Incident Badge',
    description: 'The incident card as a badge: a house in the colour of what needs attention, a tap opens the card.',
    preview: true,
  });
}

console.info(
  `%c NOT ANOTHER ROOM CARD %c v${__VERSION__} `,
  'color: white; background: #7aa2be; font-weight: 600;',
  'color: #7aa2be; background: transparent;',
);
