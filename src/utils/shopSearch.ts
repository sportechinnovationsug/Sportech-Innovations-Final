import type { ShopOrder, ShopProduct } from '../types';
import { searchFields } from './smartSearch';

/** What the search of the Shop looks at, for customers and in the admin pages. */
export const PRODUCT_FIELDS = searchFields<ShopProduct>([10, (p) => p.name], [8, (p) => p.sku], [6, (p) => [p.brand, p.sportName, p.sport]], [5, (p) => p.segment], [3, (p) => p.description]);

export const ORDER_FIELDS = searchFields<ShopOrder>([10, (o) => o.orderNumber], [8, (o) => o.customerName], [5, (o) => [o.district, o.customerEmail, o.customerPhone]]);
