import { addDays, format, subDays } from 'date-fns';

// Devotionals are routed by id (firestore.rules allow only name/description/url
// on the stored doc). Listed here = read in the app from
// public/devotionals/{slug}/{MM-DD}.json; anything else opens its website.
const IN_APP: Record<string, { slug: string; author: string } | undefined> = {
  spurgeon: { slug: 'morning-evening', author: 'Charles H. Spurgeon' },
  utmost: { slug: 'my-utmost', author: 'Oswald Chambers' },
  streams: { slug: 'streams-in-the-desert', author: 'L.B. Cowman' },
  insight: { slug: 'insight-for-living', author: 'Charles R. Swindoll' },
};

export const resolveDevotionalKind = (id: string): 'internal' | 'external' => (IN_APP[id] ? 'internal' : 'external');
export const getDevotionalSlug = (id: string): string | null => IN_APP[id]?.slug ?? null;
export const getDevotionalAuthor = (id: string): string | null => IN_APP[id]?.author ?? null;
export const INTERNAL_DEVOTIONAL_SLUGS = Object.values(IN_APP).flatMap((m) => (m ? [m.slug] : []));

export const getLocalMonthDay = (d: Date = new Date()) => format(d, 'MM-dd');
export const getAdjacentMonthDays = (d: Date = new Date()) => [subDays(d, 1), d, addDays(d, 1)].map((x) => getLocalMonthDay(x));
export const getRecentMonthDays = (count: number, d: Date = new Date()) =>
  Array.from({ length: count }, (_, i) => getLocalMonthDay(subDays(d, i)));

/** {{date}} → yyyy-MM-dd, plus {{YYYY}} {{MM}} {{DD}}, in local time. */
export function interpolateDevotionalUrl(url: string, d: Date = new Date()): string {
  return url
    .replace(/\{\{date\}\}/g, format(d, 'yyyy-MM-dd'))
    .replace(/\{\{YYYY\}\}/g, format(d, 'yyyy'))
    .replace(/\{\{MM\}\}/g, format(d, 'MM'))
    .replace(/\{\{DD\}\}/g, format(d, 'dd'));
}
