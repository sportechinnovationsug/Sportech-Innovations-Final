import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
} from '../../backend/compat/firestore';
import { db } from '../../backend/compat/instances';
import { PickupLocation } from '../../types';

const PICKUP_COLLECTION = 'pickup_locations';
const STORAGE_KEY = 'sportech_shop_pickup_locations_v1';

export const DEFAULT_PICKUP_LOCATIONS: PickupLocation[] = [];

function notifyPickupLocationsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('sportech_pickup_locations_updated'));
  }
}

export const pickupLocationsService = {
  getLocalPickupLocations(): PickupLocation[] {
    try {
      const cached = localStorage.getItem(STORAGE_KEY);
      if (cached !== null) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Failed to parse cached pickup locations:', e);
    }
    return [];
  },

  setLocalCache(locations: PickupLocation[]) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(locations));
    } catch (e) {
      console.warn('Failed to cache pickup locations locally:', e);
    }
  },

  async fetchPickupLocations(): Promise<PickupLocation[]> {
    try {
      const colRef = collection(db, PICKUP_COLLECTION);
      const snapshot = await getDocs(colRef);

      if (!snapshot.empty) {
        const locations: PickupLocation[] = [];
        snapshot.forEach((d) => {
          locations.push({ id: d.id, ...d.data() } as PickupLocation);
        });
        locations.sort((a, b) => {
          if (a.isActive === b.isActive) {
            return a.name.localeCompare(b.name);
          }
          return a.isActive ? -1 : 1;
        });

        this.setLocalCache(locations);
        return locations;
      }
      return this.getLocalPickupLocations();
    } catch (err) {
      console.warn('Failed to fetch pickup locations from the database, using cache:', err);
      return this.getLocalPickupLocations();
    }
  },

  async savePickupLocation(data: Partial<PickupLocation>): Promise<PickupLocation> {
    const rawId = data.id || `pickup_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const now = new Date().toISOString();

    const location: PickupLocation = {
      id,
      name: data.name?.trim() || 'Sportech Pickup Point',
      address: data.address?.trim() || '',
      district: data.district || 'Kampala Central (Nakasero / Kololo / Lugogo)',
      contactPhone: data.contactPhone?.trim() || '',
      contactPerson: data.contactPerson?.trim() || '',
      operatingHours: data.operatingHours?.trim() || 'Mon - Sat: 8:00 AM - 7:00 PM',
      instructions: data.instructions?.trim() || 'Collect your athletic gear with your Order Number and ID.',
      isActive: data.isActive ?? true,
      createdAt: data.createdAt || now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, PICKUP_COLLECTION, id), location, { merge: true });
    } catch (err) {
      console.warn('Error saving pickup location to the database:', err);
    }

    const current = this.getLocalPickupLocations();
    const existingIndex = current.findIndex((l) => l.id === id);
    let updated: PickupLocation[];
    if (existingIndex >= 0) {
      updated = [...current];
      updated[existingIndex] = location;
    } else {
      updated = [location, ...current];
    }
    this.setLocalCache(updated);
    notifyPickupLocationsUpdated();

    return location;
  },

  async deletePickupLocation(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, PICKUP_COLLECTION, id));
    } catch (err) {
      console.warn('Error deleting pickup location from the database:', err);
    }

    const current = this.getLocalPickupLocations();
    const updated = current.filter((l) => l.id !== id);
    this.setLocalCache(updated);
    notifyPickupLocationsUpdated();
  },

  async togglePickupLocationStatus(id: string, isActive: boolean): Promise<void> {
    try {
      await setDoc(
        doc(db, PICKUP_COLLECTION, id),
        { isActive, updatedAt: new Date().toISOString() },
        { merge: true }
      );
    } catch (err) {
      console.warn('Error toggling pickup location status in the database:', err);
    }

    const current = this.getLocalPickupLocations();
    const updated = current.map((l) =>
      l.id === id ? { ...l, isActive, updatedAt: new Date().toISOString() } : l
    );
    this.setLocalCache(updated);
    notifyPickupLocationsUpdated();
  },
};
