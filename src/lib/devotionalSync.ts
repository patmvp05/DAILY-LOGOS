import type { Devotional } from '../types';
import { DEFAULT_DEVOTIONALS } from './storage';

// "My Devotionals" syncs. The cloud copy is the master list and the built-in
// entries are stored in it like any other, so deleting one on a phone removes
// it on the iPad too.

const DEFAULT_ORDER = new Map(DEFAULT_DEVOTIONALS.map((d, i) => [d.id, i]));

/** firestore.rules isValidDevotional: url.size() <= 500. */
export const MAX_DEVOTIONAL_URL_LENGTH = 500;

const rank = (d: Devotional) => DEFAULT_ORDER.get(d.id) ?? DEFAULT_ORDER.size;

/**
 * Built-ins in their usual order, then the user's own by name. A snapshot
 * arrives sorted by document id (a random UUID), so this keeps the list still.
 */
export function orderDevotionals(list: Devotional[]): Devotional[] {
  return [...list].sort((a, b) =>
    rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id));
}

/** firestore.rules requires EXACTLY these three fields: the id is the document name, never a field. */
export function toDevotionalDoc(d: Devotional): { name: string; description: string; url: string } {
  return { name: d.name, description: d.description, url: d.url };
}

/**
 * What to upload on the first snapshot after launch. An empty cloud gets
 * everything on this device. Otherwise the cloud wins and only the user's own
 * additions go up: a built-in missing from it was deleted on another device.
 */
export function devotionalsToUpload(local: Devotional[], cloud: Devotional[]): Devotional[] {
  const inCloud = new Set(cloud.map((d) => d.id));
  return local.filter((d) => !inCloud.has(d.id) && (cloud.length === 0 || !DEFAULT_ORDER.has(d.id)));
}
