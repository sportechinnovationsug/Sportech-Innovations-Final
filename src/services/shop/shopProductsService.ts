import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  runTransaction,
} from '../../backend/compat/firestore';
import { auth, db, BACKEND_PROVIDER } from '../../backend/compat/instances';
import { callFunction } from '../../backend/supabase/repository';
import { COLLECTIONS } from '../../backend/supabase/tables';
import { fromRow } from '../../backend/supabase/mapper';
import { assertAuthenticatedUidMatch } from '../../utils/rbac';
import {
  ShopProduct,
  ShopOrder,
  SportCategory,
  ProductSegment,
  ShopCategory,
  OrderStatus,
  ShopPaymentStatus,
} from '../../types';
import { SPORTS_LIST } from '../../data/shopData';

const PRODUCTS_COL = 'products';
const ORDERS_COL = 'orders';
const LOCAL_CUSTOM_PRODUCTS_KEY = 'sportech_shop_custom_products_v1';
const LEGACY_LOCAL_ORDERS_KEY = 'sportech_shop_local_orders_v1';
const LOCAL_DELETED_PRODUCT_IDS_KEY = 'sportech_shop_deleted_product_ids_v1';

// Never persist customer order PII (name, phone, email, address) into localStorage.
let sessionOrdersCache: ShopOrder[] = [];

function scrubLegacyLocalOrdersKey(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(LEGACY_LOCAL_ORDERS_KEY);
    }
  } catch {
    // Ignore restricted storage environments
  }
}

export function isLegacyMockProduct(p: Partial<ShopProduct>): boolean {
  if (!p) return true;
  if (
    p.id &&
    (p.id.startsWith('prod-fb-') ||
      p.id.startsWith('prod-run-') ||
      p.id.startsWith('prod-bb-') ||
      p.id.startsWith('prod-gym-') ||
      p.id.startsWith('prod-box-') ||
      p.id.startsWith('prod-rugby-') ||
      p.id.startsWith('prod-tennis-') ||
      p.id.startsWith('prod-cycling-') ||
      p.id.startsWith('prod-multi-') ||
      p.id.startsWith('prod-rec-'))
  ) {
    return true;
  }
  if (
    typeof p.imageUrl === 'string' &&
    (p.imageUrl.includes('/src/assets/images/product_') || p.imageUrl.includes('/src/assets/images/hero_'))
  ) {
    return true;
  }
  return false;
}

function getLocalCustomProducts(): ShopProduct[] {
  try {
    const raw = localStorage.getItem(LOCAL_CUSTOM_PRODUCTS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as ShopProduct[];
    return list.filter((p) => !isLegacyMockProduct(p));
  } catch {
    return [];
  }
}

function getLocalDeletedIds(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_DELETED_PRODUCT_IDS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function saveProductLocally(prod: ShopProduct) {
  try {
    const current = getLocalCustomProducts();
    const filtered = current.filter((p) => p.id !== prod.id);
    filtered.unshift(prod);
    localStorage.setItem(LOCAL_CUSTOM_PRODUCTS_KEY, JSON.stringify(filtered));

    const deletedIds = getLocalDeletedIds();
    const updatedDeleted = deletedIds.filter((id) => id !== prod.id);
    localStorage.setItem(LOCAL_DELETED_PRODUCT_IDS_KEY, JSON.stringify(updatedDeleted));
  } catch {
    // Ignore storage quota / restriction
  }
}

function removeProductLocally(productId: string) {
  try {
    const current = getLocalCustomProducts();
    const filtered = current.filter((p) => p.id !== productId);
    localStorage.setItem(LOCAL_CUSTOM_PRODUCTS_KEY, JSON.stringify(filtered));

    const deletedIds = getLocalDeletedIds();
    if (!deletedIds.includes(productId)) {
      deletedIds.push(productId);
      localStorage.setItem(LOCAL_DELETED_PRODUCT_IDS_KEY, JSON.stringify(deletedIds));
    }
  } catch {
    // Ignore storage quota / restriction
  }
}

function getLocalOrders(): ShopOrder[] {
  scrubLegacyLocalOrdersKey();
  return [...sessionOrdersCache];
}

function saveOrderLocally(order: ShopOrder) {
  scrubLegacyLocalOrdersKey();
  const filtered = sessionOrdersCache.filter((o) => o.id !== order.id);
  filtered.unshift(order);
  sessionOrdersCache = filtered.slice(0, 50);
}

function updateOrderLocally(orderId: string, orderStatus: OrderStatus) {
  scrubLegacyLocalOrdersKey();
  sessionOrdersCache = sessionOrdersCache.map((o) => {
    if (o.id === orderId) {
      return {
        ...o,
        orderStatus,
        updatedAt: new Date().toISOString(),
      };
    }
    return o;
  });
}

export async function fetchShopProducts(sport?: SportCategory, segment?: ProductSegment): Promise<ShopProduct[]> {
  const deletedIds = new Set(getLocalDeletedIds());
  const productMap = new Map<string, ShopProduct>();

  const localProds = getLocalCustomProducts();
  for (const p of localProds) {
    if (!deletedIds.has(p.id) && !isLegacyMockProduct(p)) {
      productMap.set(p.id, p);
    }
  }

  try {
    const snap = await getDocs(collection(db, PRODUCTS_COL));
    if (!snap.empty) {
      for (const d of snap.docs) {
        if (!deletedIds.has(d.id)) {
          const remoteProd = { id: d.id, ...d.data() } as ShopProduct;
          if (!isLegacyMockProduct(remoteProd)) {
            productMap.set(d.id, remoteProd);
          }
        }
      }
    }
  } catch (error: any) {
    console.warn('Product catalogue read notice, using cached catalog:', error?.code || 'offline-fallback');
  }

  let result = Array.from(productMap.values());

  if (sport) {
    result = result.filter((p) => p.sport === sport);
  }
  if (segment) {
    result = result.filter((p) => p.segment === segment);
  }

  return result;
}

export async function fetchShopCategories(): Promise<ShopCategory[]> {
  return SPORTS_LIST.map((sp) => ({
    id: sp.id,
    name: sp.name,
    slug: sp.id,
    description: sp.description,
    sport: sp.id,
  }));
}

export async function saveShopProduct(
  product: ShopProduct
): Promise<{ success: boolean; isLocalFallback: boolean; message: string }> {
  if (!auth.currentUser?.uid) {
    const err = new Error('Administrator sign-in is required to save shop products.');
    (err as any).code = 'auth/unauthenticated';
    throw err;
  }

  const safeId = product.id.replace(/[^a-zA-Z0-9_-]/g, '-');
  const rawCopy: Record<string, unknown> = {
    ...product,
    id: safeId,
    updatedAt: new Date().toISOString(),
  };
  delete rawCopy.lastOrderId;
  const sanitizedProduct = rawCopy as unknown as ShopProduct;

  await setDoc(doc(db, PRODUCTS_COL, safeId), sanitizedProduct);
  saveProductLocally(sanitizedProduct);

  return {
    success: true,
    isLocalFallback: false,
    message: 'Product saved to Sportech Shop catalog.',
  };
}

export async function removeShopProduct(productId: string): Promise<{ success: boolean }> {
  if (!auth.currentUser?.uid) {
    const err = new Error('Administrator sign-in is required to remove shop products.');
    (err as any).code = 'auth/unauthenticated';
    throw err;
  }

  await deleteDoc(doc(db, PRODUCTS_COL, productId));
  removeProductLocally(productId);

  try {
    window.dispatchEvent(new Event('sportech_catalog_updated'));
  } catch {}

  return { success: true };
}

/**
 * Places an order and returns it as stored.
 *
 * Supabase: the database function place_order() takes the order, re-prices
 * every line and the delivery fee from the catalogue, checks and reduces stock
 * in one transaction, and returns the stored order. Customers cannot write
 * orders or stock directly, so the returned totals are the ones charged.
 * Firebase: unchanged client-side transaction.
 */
export async function placeShopOrder(order: ShopOrder): Promise<ShopOrder> {
  const verifiedCustomerUid = assertAuthenticatedUidMatch(
    auth.currentUser?.uid,
    order.customerId,
    'placing a shop order'
  );

  const orderRef = doc(collection(db, ORDERS_COL));
  const rawOrderId = order.id || orderRef.id;
  const orderId = rawOrderId.replace(/[^a-zA-Z0-9_-]/g, '-');

  const orderToSave: ShopOrder = {
    ...order,
    id: orderId,
    customerId: verifiedCustomerUid,
    createdAt: order.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (BACKEND_PROVIDER === 'supabase') {
    const row = await callFunction<Record<string, unknown>>('place_order', { p_order: orderToSave });
    const stored = fromRow<ShopOrder>(COLLECTIONS.orders, row);
    saveOrderLocally(stored);
    return stored;
  }

  let items: { productId: string; quantity: number }[] = [];
  try {
    items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
  } catch {
    items = [];
  }

  const targetRef = doc(db, ORDERS_COL, orderId);
  await runTransaction(db, async (transaction) => {
    for (const item of items) {
      if (!item.productId) continue;
      const qty = Math.floor(Number(item.quantity) || 0);
      if (qty <= 0) {
        throw new Error('Invalid order item quantity.');
      }
      const prodRef = doc(db, PRODUCTS_COL, item.productId);
      const prodDoc = await transaction.get(prodRef);
      if (prodDoc.exists()) {
        const currentStock = Number(prodDoc.data().stockQuantity ?? 0);
        if (currentStock < qty) {
          throw new Error(
            `Insufficient stock for ${String(prodDoc.data().name || item.productId)} (${currentStock} remaining).`
          );
        }
        transaction.update(prodRef, {
          stockQuantity: currentStock - qty,
          lastOrderId: orderId,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    transaction.set(targetRef, orderToSave);
  });

  saveOrderLocally(orderToSave);
  return orderToSave;
}

export async function fetchCustomerShopOrders(customerId: string): Promise<ShopOrder[]> {
  if (!auth.currentUser?.uid) {
    return [];
  }
  const verifiedCustomerUid = assertAuthenticatedUidMatch(
    auth.currentUser.uid,
    customerId,
    'viewing customer orders'
  );

  const orderMap = new Map<string, ShopOrder>();

  const localOrders = getLocalOrders().filter((o) => o.customerId === verifiedCustomerUid);
  for (const o of localOrders) {
    const key = o.id || o.orderNumber;
    if (key) {
      orderMap.set(key, { ...o, id: key });
    }
  }

  try {
    const q = query(collection(db, ORDERS_COL), where('customerId', '==', verifiedCustomerUid));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      orderMap.set(d.id, { id: d.id, ...d.data() } as ShopOrder);
    }
  } catch (error: any) {
    console.warn('Customer orders fetch notice:', error?.code || 'fetch-notice');
  }

  const parseTime = (val: unknown) => {
    if (!val) return 0;
    if (typeof val === 'number') return val;
    if (typeof val === 'object' && val !== null && 'seconds' in val && typeof (val as { seconds: unknown }).seconds === 'number') {
      return ((val as { seconds: number }).seconds) * 1000;
    }
    const t = new Date(String(val)).getTime();
    return isNaN(t) ? 0 : t;
  };

  return Array.from(orderMap.values()).sort((a, b) => parseTime(b.createdAt) - parseTime(a.createdAt));
}

export async function fetchAllShopOrders(): Promise<ShopOrder[]> {
  const orderMap = new Map<string, ShopOrder>();

  const localOrders = getLocalOrders();
  for (const o of localOrders) {
    const key = o.id || o.orderNumber;
    if (key) {
      orderMap.set(key, { ...o, id: key });
    }
  }

  try {
    const snap = await getDocs(collection(db, ORDERS_COL));
    for (const d of snap.docs) {
      orderMap.set(d.id, { id: d.id, ...d.data() } as ShopOrder);
    }
  } catch (error: any) {
    console.warn('All orders fetch notice:', error?.code || 'fetch-notice');
  }

  const parseTime = (val: unknown) => {
    if (!val) return 0;
    if (typeof val === 'number') return val;
    if (typeof val === 'object' && val !== null && 'seconds' in val && typeof (val as { seconds: unknown }).seconds === 'number') {
      return ((val as { seconds: number }).seconds) * 1000;
    }
    const t = new Date(String(val)).getTime();
    return isNaN(t) ? 0 : t;
  };

  return Array.from(orderMap.values()).sort((a, b) => parseTime(b.createdAt) - parseTime(a.createdAt));
}

/** Customer cancels their own order while it is still waiting (task 6.2).
 *  The database checks ownership and status, and puts the stock back. */
export async function cancelMyShopOrder(orderId: string): Promise<void> {
  if (!auth.currentUser?.uid) {
    const err = new Error('Please sign in to cancel an order.');
    (err as any).code = 'auth/unauthenticated';
    throw err;
  }
  await callFunction<Record<string, unknown>>('cancel_my_order', { p_order_id: orderId });
  updateOrderLocally(orderId, 'cancelled');
}

/** Shop admin records that the customer has paid (or undoes it). Task 6.3. */
export async function updateShopOrderPayment(orderId: string, paymentStatus: ShopPaymentStatus): Promise<void> {
  if (!auth.currentUser?.uid) {
    const err = new Error('Administrator sign-in is required to record a payment.');
    (err as any).code = 'auth/unauthenticated';
    throw err;
  }
  await updateDoc(doc(db, ORDERS_COL, orderId), {
    paymentStatus,
    updatedAt: new Date().toISOString(),
  });
  sessionOrdersCache = sessionOrdersCache.map((o) => (o.id === orderId ? { ...o, paymentStatus } : o));
}

export async function updateShopOrderFulfillment(
  orderId: string,
  orderStatus: ShopOrder['orderStatus']
): Promise<void> {
  if (!auth.currentUser?.uid) {
    const err = new Error('Administrator sign-in is required to update order fulfillment.');
    (err as any).code = 'auth/unauthenticated';
    throw err;
  }

  await updateDoc(doc(db, ORDERS_COL, orderId), {
    orderStatus,
    updatedAt: new Date().toISOString(),
  });
  updateOrderLocally(orderId, orderStatus);
}
