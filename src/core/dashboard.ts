// Which of our cards are on a dashboard (#234): the incident card asks exactly those – explicit, nothing guessed.

/** card types the incident card can ask */
const TYPES = new Set(['custom:not-another-room-card', 'custom:not-another-device-card']);

export type CardConfig = Record<string, unknown> & { type: string };

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** a page or card only for other users does not count; a page merely hidden from the tabs (`visible: false`) does */
function forUser(x: Record<string, unknown>, user: string | undefined): boolean {
  if (Array.isArray(x.visible) && !x.visible.some((v) => isObject(v) && v.user === user)) return false;
  if (!Array.isArray(x.visibility)) return true;
  return !x.visibility.some((c) => isObject(c) && c.condition === 'user' && Array.isArray(c.users) && !c.users.includes(user));
}

/** one of our cards and where it is: the dashboard's address and the page's title (without one its number) */
export interface Placed {
  config: CardConfig;
  board: string;
  page: string | number;
}

/** our cards on these dashboards, in their order – also inside stacks, sections and other cards; equal ones once */
export function ourCards(boards: Array<{ board: string; config: unknown }>, user?: string): Placed[] {
  const out = new Map<string, Placed>();
  let board = '';
  let page: string | number = 0;
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!isObject(x) || !forUser(x, user)) return;
    if (typeof x.type === 'string' && TYPES.has(x.type)) {
      const { grid_options: _g, layout_options: _l, view_layout: _v, visibility: _c, ...rest } = x;
      const key = JSON.stringify(rest);
      if (!out.has(key)) out.set(key, { config: x as CardConfig, board, page });
      return;
    }
    Object.values(x).forEach(walk);
  };
  for (const b of boards) {
    board = b.board;
    const views = isObject(b.config) && Array.isArray(b.config.views) ? b.config.views : [];
    views.forEach((view: unknown, i: number) => {
      const name = isObject(view) ? view.title || view.path : undefined;
      page = typeof name === 'string' ? name : i + 1;
      walk(view);
    });
  }
  return [...out.values()];
}

/** a dashboard's address (or its first part) as `lovelace/config` wants it: null = the default one */
export function urlPath(pathname: string): string | null {
  const p = pathname.replace(/^\//, '').split('/')[0];
  return !p || p === 'lovelace' ? null : p;
}

/** a dashboard that makes its cards itself – they are not in its configuration */
export const isGenerated = (config: unknown): boolean => isObject(config) && (isObject(config.strategy) || (Array.isArray(config.views) && config.views.some((v) => isObject(v) && isObject(v.strategy))));
