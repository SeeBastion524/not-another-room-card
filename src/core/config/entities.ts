import type { Channel, RoomCardModel } from './types.js';

function addChannel(ids: Set<string>, ch: Channel): void {
  if (ch.climate) ids.add(ch.climate);
  if (ch.current) ids.add(ch.current);
  if (ch.target) ids.add(ch.target);
  ch.actuators?.members.forEach((m) => ids.add(m.entity));
}

/** Every entity the card reads – the basis for shouldUpdate (performance core). */
export function watchedEntityIds(model: RoomCardModel): Set<string> {
  const ids = new Set<string>();
  for (const h of model.header) {
    if (h.kind === 'value') {
      ids.add(h.entity);
      h.lanes?.forEach((m) => ids.add(m.entity));
      if (h.color?.entity) ids.add(h.color.entity);
    } else {
      addChannel(ids, h.channel);
    }
  }
  model.battery.forEach((b) => ids.add(b));
  model.windows.forEach((w) => ids.add(w));
  model.warnings.forEach((w) => ids.add(w));
  // an outdoor card follows its weather entity (gusts, UV, condition – #194)
  if (model.roomType === 'outdoor' && model.outdoor) ids.add(model.outdoor);
  model.pollen.forEach((p) => ids.add(p.entity));
  if (model.link) ids.add(model.link);
  model.uptime.forEach((u) => ids.add(u.entity));
  if (model.occupancy) model.occupancy.forEach((o) => ids.add(o));
  for (const el of model.elements) {
    if (el.kind === 'value') {
      ids.add(el.entity);
      el.details.forEach((d) => ids.add(d));
      el.actuators.forEach((d) => ids.add(d));
      if (el.color?.entity) ids.add(el.color.entity);
    }
    else {
      el.channels.forEach((ch) => addChannel(ids, ch));
      el.signals.forEach((s) => ids.add(s));
    }
  }
  return ids;
}
