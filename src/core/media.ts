// Media player element: what is playing instead of "playing" – title (else app or source), the cover art.
import type { HassEntity } from './types.js';

export interface MediaInfo {
  /** short text under the circle */
  text?: string;
  /** title · artist · app (tooltip) */
  full: string;
  /** cover art URL (HA proxy) */
  picture?: string;
  paused: boolean;
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined);

/** only while playing or paused; undefined otherwise (off, idle, standby …) */
export function mediaInfo(s: HassEntity | undefined): MediaInfo | undefined {
  if (!s || !s.entity_id.startsWith('media_player.') || (s.state !== 'playing' && s.state !== 'paused')) return undefined;
  const a = s.attributes;
  const title = str(a.media_title);
  const app = str(a.app_name) ?? str(a.source);
  return {
    text: title ?? app,
    full: [title, str(a.media_artist) ?? str(a.media_album_name), app].filter(Boolean).join(' · '),
    picture: str(a.entity_picture),
    paused: s.state === 'paused',
  };
}
