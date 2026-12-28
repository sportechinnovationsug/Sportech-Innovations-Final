import { getSupabase } from '../../backend/supabase/client';

/** Sportech Fitness, piece F16b: equipment of a programme or test that Sportech Shop really sells. */
export interface ShopItem { id: string; name: string; price: number; imageUrl: string }

const EMPTY_WORDS = new Set('a an the of your some for with own any one two three'.split(' '));
const words = (text: string) =>
  text.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 1 && !EMPTY_WORDS.has(w)).map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));

/**
 * One product for each thing: every word of the thing is in the name of the product. "4 cones" fits
 * "Training Cones, set of 10". A name that ends with the thing comes first, so "ball" finds a ball
 * and not a ball pump.
 */
export const fittingProducts = (things: string[], products: ShopItem[]): ShopItem[] => {
  const found = new Map<string, ShopItem>();
  for (const thing of things.flatMap((t) => t.split(/,|\band\b|\bor\b/i))) {
    const need = words(thing);
    if (!need.length) continue;
    const last = need[need.length - 1];
    const best = products
      .map((p) => ({ p, name: words(p.name) }))
      .filter(({ name }) => need.every((w) => name.includes(w)))
      .sort((a, b) => Number(b.name.at(-1) === last) - Number(a.name.at(-1) === last) || a.name.length - b.name.length || a.p.price - b.p.price)[0];
    if (best) found.set(best.p.id, best.p);
  }
  return [...found.values()].slice(0, 6);
};

/** What the Shop sells now: shown and in stock. */
export const productsOnSale = async (): Promise<ShopItem[]> => {
  const { data, error } = await getSupabase().from('products').select('id,name,price,image_url').eq('is_active', true).gt('stock_quantity', 0).order('name').limit(1000);
  if (error) throw new Error('The Shop could not be read.');
  return (data ?? []).map((r) => ({ id: String(r.id), name: String(r.name), price: Number(r.price) || 0, imageUrl: (r.image_url as string) || '' }));
};
