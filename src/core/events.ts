/** Dispatches a Home Assistant frontend event (e.g. hass-more-info). */
export function fireEvent(node: HTMLElement, type: string, detail?: unknown): void {
  node.dispatchEvent(
    new CustomEvent(type, { detail, bubbles: true, composed: true, cancelable: false }),
  );
}

export function openMoreInfo(node: HTMLElement, entityId: string): void {
  fireEvent(node, 'hass-more-info', { entityId });
}

/** Navigate to the HA device page (admin only – callers check). */
export function openDevicePage(deviceId: string): void {
  window.history.pushState(null, '', `/config/devices/device/${deviceId}`);
  window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
}
