import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Plus,
  Edit2,
  Trash2,
  CheckCircle,
  AlertCircle,
  Clock,
  Phone,
  X,
  RefreshCw,
  Building2,
} from 'lucide-react';
import { PickupLocation } from '../../types';
import { pickupLocationsService } from '../../services/shop/shopPickupLocations';
import { UGANDAN_DISTRICTS } from '../../data/shopData';

export const ShopPickupLocationsManager: React.FC = () => {
  const [locations, setLocations] = useState<PickupLocation[]>(() =>
    pickupLocationsService.getLocalPickupLocations()
  );
  const [loading, setLoading] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState(UGANDAN_DISTRICTS[0].name);
  const [contactPhone, setContactPhone] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [operatingHours, setOperatingHours] = useState('Mon - Sat: 8:00 AM - 7:00 PM');
  const [instructions, setInstructions] = useState(
    'Present your Order Number and phone confirmation upon arrival.'
  );
  const [isActive, setIsActive] = useState(true);

  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locationToDelete, setLocationToDelete] = useState<PickupLocation | null>(null);

  const loadLocations = async () => {
    setLoading(true);
    try {
      const data = await pickupLocationsService.fetchPickupLocations();
      setLocations(data);
    } catch (err) {
      console.warn('Error loading pickup points:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLocations();
    const handleUpdate = () => {
      setLocations(pickupLocationsService.getLocalPickupLocations());
    };
    window.addEventListener('sportech_pickup_locations_updated', handleUpdate);
    return () => window.removeEventListener('sportech_pickup_locations_updated', handleUpdate);
  }, []);

  const handleStartAdd = () => {
    setEditingId(null);
    setName('');
    setAddress('');
    setDistrict(UGANDAN_DISTRICTS[0].name);
    setContactPhone('');
    setContactPerson('');
    setOperatingHours('Mon - Sat: 8:00 AM - 7:00 PM');
    setInstructions('Present your Order Number and phone confirmation upon arrival.');
    setIsActive(true);
    setIsEditing(true);
  };

  const handleStartEdit = (loc: PickupLocation) => {
    setEditingId(loc.id);
    setName(loc.name);
    setAddress(loc.address);
    setDistrict(loc.district);
    setContactPhone(loc.contactPhone);
    setContactPerson(loc.contactPerson || '');
    setOperatingHours(loc.operatingHours);
    setInstructions(loc.instructions || '');
    setIsActive(loc.isActive);
    setIsEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim() || !contactPhone.trim()) {
      setErrorMsg('Please provide point name, physical address, and contact phone.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      await pickupLocationsService.savePickupLocation({
        id: editingId || undefined,
        name,
        address,
        district,
        contactPhone,
        contactPerson,
        operatingHours,
        instructions,
        isActive,
      });

      setSuccessMsg(
        editingId
          ? 'Pickup point updated successfully!'
          : 'New pickup point added and published to athlete checkout!'
      );
      setIsEditing(false);
      setTimeout(() => setSuccessMsg(null), 3000);
      loadLocations();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save pickup location.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!locationToDelete) return;
    try {
      await pickupLocationsService.deletePickupLocation(locationToDelete.id);
      setLocationToDelete(null);
      setSuccessMsg('Pickup point removed.');
      setTimeout(() => setSuccessMsg(null), 3000);
      loadLocations();
    } catch {
      setErrorMsg('Failed to delete pickup location.');
    }
  };

  const handleToggleActive = async (loc: PickupLocation) => {
    try {
      await pickupLocationsService.togglePickupLocationStatus(loc.id, !loc.isActive);
      loadLocations();
    } catch (err) {
      console.warn('Toggle status error:', err);
    }
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-white border border-stone-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-[#245BFF] text-white">
              <MapPin className="w-5 h-5" />
            </span>
            <h2 className="text-base font-black text-slate-900 tracking-tight">
              Customer Pickup Points &amp; Collection Hubs
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-1 max-w-xl">
            Create and manage physical locations across Kampala and sports stadiums where athletes can collect their orders with 0 UGX delivery fee.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isEditing && (
            <button
              type="button"
              onClick={handleStartAdd}
              className="btn-primary px-4 py-2.5 text-xs uppercase tracking-wider rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Pickup Point</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadLocations}
            className="p-2.5 rounded-xl border border-stone-200 bg-white hover:bg-[#FAF8F5] text-slate-600 cursor-pointer transition-colors"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isEditing && (
        <form onSubmit={handleSave} className="p-6 bg-white border border-stone-200 rounded-2xl shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <h3 className="font-bold text-sm text-[#111111] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#245BFF]" />
              <span>{editingId ? 'Edit Pickup Point' : 'Create New Customer Pickup Point'}</span>
            </h3>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                Pickup Point / Station Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Pickup station name"
                className="w-full bg-[#FAF8F5] border border-stone-200 rounded-xl p-2.5 text-[#111111] font-semibold focus:bg-white focus:border-[#245BFF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Region / District *</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full bg-[#FAF8F5] border border-stone-200 rounded-xl p-2.5 text-[#111111] font-semibold focus:bg-white focus:border-[#245BFF] focus:outline-none cursor-pointer"
              >
                {UGANDAN_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-700 font-bold mb-1">Physical Street Address *</label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street address or station location"
                className="w-full bg-[#FAF8F5] border border-stone-200 rounded-xl p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Contact Phone *</label>
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Contact phone number"
                className="w-full bg-[#FAF8F5] border border-stone-200 rounded-xl p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Attendant / Coordinator Name</label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Station Manager"
                className="w-full bg-[#FAF8F5] border border-stone-200 rounded-xl p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Operating Hours</label>
              <input
                type="text"
                value={operatingHours}
                onChange={(e) => setOperatingHours(e.target.value)}
                className="w-full bg-[#FAF8F5] border border-stone-200 rounded-xl p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 pt-4">
              <input
                id="pickup-active-toggle"
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 accent-[#245BFF] rounded cursor-pointer"
              />
              <label htmlFor="pickup-active-toggle" className="font-bold text-slate-800 cursor-pointer">
                Active and selectable at checkout
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-700 font-bold mb-1">Collection Instructions</label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full bg-[#FAF8F5] border border-stone-200 rounded-xl p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 flex justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="btn-primary px-5 py-2 rounded-xl text-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>{editingId ? 'Update Point' : 'Save & Publish Point'}</span>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {locations.length === 0 ? (
          <div className="p-8 text-center bg-white border border-stone-200 rounded-2xl text-slate-400 text-xs">
            No pickup points found. Click &quot;Add Pickup Point&quot; above to create one.
          </div>
        ) : (
          locations.map((loc) => (
            <div
              key={loc.id}
              className={`p-5 rounded-2xl border transition-all ${
                loc.isActive
                  ? 'bg-white border-stone-200 shadow-2xs hover:border-stone-300'
                  : 'bg-stone-50/70 border-stone-200 opacity-70'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-[#111111]">{loc.name}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        loc.isActive
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-stone-100 text-slate-600 border-stone-200'
                      }`}
                    >
                      {loc.isActive ? 'Active for Checkout' : 'Paused'}
                    </span>
                    <span className="text-[10px] bg-[#EEF3FF] text-[#245BFF] border border-blue-200 px-2 py-0.5 rounded-full font-medium">
                      FREE Pickup
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 flex items-center gap-1.5 font-medium">
                    <MapPin className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />
                    <span>{loc.address}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 font-normal">{loc.district}</span>
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1">
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3 h-3 text-slate-400" />
                      <span>{loc.contactPhone}</span>
                      {loc.contactPerson && (
                        <span className="text-slate-600 font-medium">({loc.contactPerson})</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{loc.operatingHours}</span>
                    </div>
                  </div>

                  {loc.instructions && (
                    <p className="text-[11px] text-slate-500 bg-[#FAF8F5] p-2 rounded-lg border border-stone-200/70 mt-2">
                      <span className="font-semibold text-slate-700">Collection Instructions: </span>
                      {loc.instructions}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 self-start sm:self-center shrink-0 pt-2 sm:pt-0">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(loc)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                      loc.isActive
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    {loc.isActive ? 'Pause Point' : 'Activate'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStartEdit(loc)}
                    className="p-2 text-slate-500 hover:text-[#245BFF] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer border border-stone-200"
                    title="Edit point details"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setLocationToDelete(loc)}
                    className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer border border-stone-200"
                    title="Delete point"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {locationToDelete && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div
            onClick={() => setLocationToDelete(null)}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
          />
          <div className="min-h-screen px-4 text-center flex items-center justify-center p-4">
            <div className="inline-block w-full max-w-md p-6 my-8 text-left align-middle bg-white border border-stone-200 shadow-xl rounded-2xl overflow-hidden relative">
              <div className="flex items-center gap-3 text-rose-600 mb-3">
                <AlertCircle className="w-6 h-6" />
                <h3 className="text-base font-bold text-slate-900">Delete Pickup Point?</h3>
              </div>
              <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                Are you sure you want to delete{' '}
                <strong className="text-slate-900 font-bold">&quot;{locationToDelete.name}&quot;</strong>?
                Customers will no longer be able to select this location for 0 UGX self-pickup during checkout.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLocationToDelete(null)}
                  className="btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
