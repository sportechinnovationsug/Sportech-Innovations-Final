import { useShopSports } from '../../hooks/useShopSports';
import React, { useState, useEffect } from 'react';
import {
  X,
  Package,
  ShoppingBag,
  TrendingUp,
  AlertTriangle,
  Plus,
  Trash2,
  Edit2,
  RefreshCw,
  Search,
  Check,
  CheckCircle,
  FileText,
  Globe,
  Save,
  RotateCcw,
  Home,
  MapPin,
  Menu,
  HelpCircle,
  BarChart3,
  CreditCard,
} from 'lucide-react';
import { SportechShopLogo } from '../SportechShopLogo';
import {
  ShopProduct,
  ShopOrder,
  OrderStatus,
  SportCategory,
  ProductSegment,
} from '../../types';
import {
  fetchShopProducts,
  fetchAllShopOrders,
  saveShopProduct,
  removeShopProduct,
  updateShopOrderFulfillment,
  updateShopOrderPayment,
} from '../../services/shop/shopProductsService';
import { formatUGX, formatShopDate, shopPaymentShortLabel } from '../../services/shop/shopFormat';
import { SPORTS_LIST, SEGMENTS_LIST } from '../../data/shopData';
import {
  shopSiteContentService,
  AboutUsContent,
  ContactUsContent,
  HomePageContent,
  DEFAULT_HOME_CONTENT,
} from '../../services/shop/shopSiteContent';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { ShopProductImageManager } from './ShopProductImageManager';
import { ShopHomePageCMS } from './ShopHomePageCMS';
import { ShopPickupLocationsManager } from './ShopPickupLocationsManager';
import { ShopHelpCenterCMS } from './ShopHelpCenterCMS';
import { ShopSalesReports } from './ShopSalesReports';
import { AdminPaymentsPanel } from '../admin/AdminPaymentsPanel';
import { useAuth } from '../../context/AuthContext';
import { hasPlatformAdminAccess, RbacContext } from '../../utils/rbac';
import { getReadableErrorMessage } from '../../firebase/errors';

export type ShopAdminTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'reports'
  | 'payments'
  | 'pickup_points'
  | 'home_cms'
  | 'content'
  | 'help_center';

interface ShopAdminWorkspaceProps {
  embedded?: boolean;
  isOpen?: boolean;
  onClose?: () => void;
  onRefreshCatalog?: () => void;
  initialTab?: ShopAdminTab;
}

const SHOP_ADMIN_TABS: Array<{ id: ShopAdminTab; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <Home className="w-4 h-4 shrink-0" /> },
  { id: 'products', label: 'Products', icon: <Package className="w-4 h-4 shrink-0" /> },
  { id: 'orders', label: 'Orders', icon: <ShoppingBag className="w-4 h-4 shrink-0" /> },
  { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
  { id: 'payments', label: 'Online payments', icon: <CreditCard className="w-4 h-4 shrink-0" /> },
  { id: 'pickup_points', label: 'Pickup Points', icon: <MapPin className="w-4 h-4 shrink-0" /> },
  { id: 'home_cms', label: 'Home page and adverts', icon: <Globe className="w-4 h-4 shrink-0" /> },
  { id: 'content', label: 'About & Contact', icon: <FileText className="w-4 h-4 shrink-0" /> },
  { id: 'help_center', label: 'Help centre', icon: <HelpCircle className="w-4 h-4 shrink-0" /> },
];

function matchesQuickFilter(
  o: ShopOrder,
  f: 'all' | 'handle' | 'unpaid' | 'paid' | 'cancelled'
): boolean {
  switch (f) {
    case 'handle':
      return ['pending', 'confirmed', 'processing'].includes(o.orderStatus);
    case 'unpaid':
      return o.orderStatus !== 'cancelled' && (o.paymentStatus || 'unpaid') === 'unpaid';
    case 'paid':
      return o.paymentStatus === 'paid';
    case 'cancelled':
      return o.orderStatus === 'cancelled';
    default:
      return true;
  }
}

export const ShopAdminWorkspace: React.FC<ShopAdminWorkspaceProps> = ({
  embedded = false,
  isOpen = true,
  onClose,
  onRefreshCatalog,
  initialTab,
}) => {
  const ourShopSports = useShopSports();
  const { user, profile, isAdmin, isSuperAdmin, isEducator } = useAuth();
  const rbacCtx: RbacContext = {
    uid: user?.uid,
    email: user?.email,
    emailVerified: user?.emailVerified,
    role: profile?.role,
    adminTier: profile?.adminTier,
    status: profile?.status,
    assignedPlatforms: profile?.assignedPlatforms,
    assignedServices: profile?.assignedServices,
    isAdminFlag: isAdmin,
    isSuperAdminFlag: isSuperAdmin,
    isEducatorFlag: isEducator,
  };
  const hasShopAdmin = hasPlatformAdminAccess(rbacCtx, 'sportech-shop');

  const [activeTab, setActiveTab] = useState<ShopAdminTab>(initialTab || 'overview');
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  // Cancelling asks first, in our own box with clear buttons.
  const [orderToCancel, setOrderToCancel] = useState<string | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if ((embedded || isOpen) && initialTab) {
      setActiveTab(initialTab);
    }
  }, [embedded, isOpen, initialTab]);

  const [homeForm, setHomeForm] = useState<HomePageContent>(
    () => shopSiteContentService.getSiteContent().home
  );
  const [homeSuccessMessage, setHomeSuccessMessage] = useState<string | null>(null);
  const [isSavingHome, setIsSavingHome] = useState(false);

  const [cmsSection, setCmsSection] = useState<'about' | 'contact'>('about');
  const [aboutForm, setAboutForm] = useState<AboutUsContent>(
    () => shopSiteContentService.getSiteContent().about
  );
  const [contactForm, setContactForm] = useState<ContactUsContent>(
    () => shopSiteContentService.getSiteContent().contact
  );
  const [cmsSuccessMessage, setCmsSuccessMessage] = useState<string | null>(null);
  const [confirmingCmsReset, setConfirmingCmsReset] = useState(false);

  const [productToDelete, setProductToDelete] = useState<ShopProduct | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);

  const [isEditingProduct, setIsEditingProduct] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [productNotice, setProductNotice] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [productForm, setProductForm] = useState<Partial<ShopProduct>>({
    name: '',
    slug: '',
    sport: SPORTS_LIST[0]?.id || 'football',
    sportName: SPORTS_LIST[0]?.name || 'Football / Soccer',
    segment: SEGMENTS_LIST[0]?.id || 'match_equipment',
    segmentName: SEGMENTS_LIST[0]?.name || 'Match & Pitch Equipment',
    price: 0,
    stockQuantity: 0,
    sku: '',
    description: '',
    imageUrl: '',
    images: [],
    currency: 'UGX',
    isActive: true,
    brand: '',
    sizes: [],
    specs: [],
  });
  const [sizesInput, setSizesInput] = useState('');
  const [specsInput, setSpecsInput] = useState('');

  const [adminSportFilter, setAdminSportFilter] = useState<string>('all');
  const [adminSegmentFilter, setAdminSegmentFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [orderQuickFilter, setOrderQuickFilter] = useState<'all' | 'handle' | 'unpaid' | 'paid' | 'cancelled'>('all');

  const loadData = async () => {
    if (!hasShopAdmin) return;
    setLoading(true);
    try {
      const [prods, ords] = await Promise.all([fetchShopProducts(), fetchAllShopOrders()]);
      setProducts(prods);
      setOrders(
        ords.sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        )
      );
    } catch (err) {
      console.error('Shop admin load error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if ((embedded || isOpen) && hasShopAdmin) {
      loadData();
      const current = shopSiteContentService.getSiteContent();
      setHomeForm(current.home);
      setAboutForm(current.about);
      setContactForm(current.contact);
      shopSiteContentService
        .syncFromFirestore()
        .then((c) => {
          setHomeForm(c.home);
          setAboutForm(c.about);
          setContactForm(c.contact);
        })
        .catch(() => {});
    }
  }, [embedded, isOpen]);

  const notifyCatalogRefresh = () => {
    if (onRefreshCatalog) {
      onRefreshCatalog();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sportech_catalog_updated'));
    }
  };

  const handleSaveHomeCMS = async (updated: HomePageContent) => {
    setIsSavingHome(true);
    try {
      setHomeForm(updated);
      shopSiteContentService.saveSiteContent({ home: updated });
      setHomeSuccessMessage('Home page content and disciplines saved and live on Sportech Shop.');
      setTimeout(() => setHomeSuccessMessage(null), 4000);
    } catch (err) {
      console.warn('Home CMS save notice:', err);
    } finally {
      setIsSavingHome(false);
    }
  };

  const handleResetHomeDefaults = () => {
    setHomeForm(DEFAULT_HOME_CONTENT);
    shopSiteContentService.saveSiteContent({ home: DEFAULT_HOME_CONTENT });
    setHomeSuccessMessage('Home page content cleared.');
    setTimeout(() => setHomeSuccessMessage(null), 3000);
  };

  const handleSaveAboutCMS = (e: React.FormEvent) => {
    e.preventDefault();
    shopSiteContentService.saveSiteContent({ about: aboutForm });
    setCmsSuccessMessage('About Us content saved and live across Sportech Shop.');
    setTimeout(() => setCmsSuccessMessage(null), 3000);
  };

  const handleSaveContactCMS = (e: React.FormEvent) => {
    e.preventDefault();
    shopSiteContentService.saveSiteContent({ contact: contactForm });
    setCmsSuccessMessage('Contact Us details saved and live across Sportech Shop.');
    setTimeout(() => setCmsSuccessMessage(null), 3000);
  };

  const handleConfirmResetCMSDefaults = () => {
    const reset = shopSiteContentService.resetToDefaults();
    setAboutForm(reset.about);
    setContactForm(reset.contact);
    setConfirmingCmsReset(false);
    setCmsSuccessMessage('About & Contact content cleared.');
    setTimeout(() => setCmsSuccessMessage(null), 3000);
  };

  if (!embedded && !isOpen) return null;

  if (!hasShopAdmin) {
    return (
      <div className="p-8 rounded-2xl bg-white border border-red-200 text-center space-y-3 max-w-lg mx-auto my-8 shadow-sm">
        <AlertTriangle className="w-10 h-10 text-red-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">Sportech Shop Admin Access Required</h3>
        <p className="text-xs text-slate-600">
          Your account is not authorized to manage Sportech Shop inventory, pricing, or customer fulfillment.
        </p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary px-4 py-2 text-xs cursor-pointer"
          >
            Return to Storefront
          </button>
        )}
      </div>
    );
  }

  // Task 6.5: honest figures. Cancelled orders never count; sales are only paid orders.
  const liveOrders = orders.filter((o) => o.orderStatus !== 'cancelled');
  const paidOrders = liveOrders.filter((o) => o.paymentStatus === 'paid');
  const unpaidOrders = liveOrders.filter((o) => o.paymentStatus !== 'paid' && o.paymentStatus !== 'refunded');
  const paidSales = paidOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
  const unpaidValue = unpaidOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
  const isToHandle = (o: ShopOrder) => ['pending', 'confirmed', 'processing'].includes(o.orderStatus);
  const toHandleCount = orders.filter(isToHandle).length;
  const pendingOrders = orders.filter((o) => o.orderStatus === 'pending').length;
  const activeProducts = products.filter((p) => p.isActive);
  const sportsWithProducts = new Set(activeProducts.map((p) => p.sport)).size;
  const lowStockProducts = products.filter((p) => p.stockQuantity <= 10);

  const handleStartAddProduct = () => {
    setProductForm({
      id: '',
      name: '',
      slug: '',
      sport: SPORTS_LIST[0]?.id || 'football',
      sportName: SPORTS_LIST[0]?.name || 'Football / Soccer',
      segment: SEGMENTS_LIST[0]?.id || 'match_equipment',
      segmentName: SEGMENTS_LIST[0]?.name || 'Match & Pitch Equipment',
      price: 0,
      stockQuantity: 0,
      sku: '',
      description: '',
      imageUrl: '',
      images: [],
      currency: 'UGX',
      isActive: true,
      brand: '',
      sizes: [],
      specs: [],
    });
    setSizesInput('');
    setSpecsInput('');
    setIsEditingProduct(true);
  };

  const handleStartEditProduct = (prod: ShopProduct) => {
    setProductForm({
      ...prod,
      images:
        prod.images && prod.images.length > 0
          ? prod.images
          : prod.imageUrl
          ? [prod.imageUrl]
          : [],
    });
    setSizesInput((prod.sizes || []).join(', '));
    setSpecsInput((prod.specs || []).join(', '));
    setIsEditingProduct(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasShopAdmin) {
      setProductNotice({
        type: 'error',
        message: 'Access denied: Sportech Shop Administrator privileges are required.',
      });
      return;
    }
    if (!productForm.name || !productForm.price) {
      setProductNotice({
        type: 'error',
        message: 'Please enter a product name and price before saving.',
      });
      return;
    }

    setIsSavingProduct(true);
    setProductNotice(null);

    try {
      const chosenSport = ourShopSports.find((s) => s.id === productForm.sport);
      const chosenSegment = SEGMENTS_LIST.find((sg) => sg.id === productForm.segment);

      const parsedSizes = sizesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedSpecs = specsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const primaryImg = productForm.imageUrl || productForm.images?.[0] || '';
      const galleryImages =
        productForm.images && productForm.images.length > 0
          ? primaryImg && !productForm.images.includes(primaryImg)
            ? [primaryImg, ...productForm.images]
            : productForm.images
          : primaryImg
          ? [primaryImg]
          : [];

      const prodToSave: ShopProduct = {
        id: productForm.id || `prod-${Date.now()}`,
        name: productForm.name,
        slug: productForm.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: productForm.description || '',
        sport: (productForm.sport as SportCategory) || 'football',
        sportName: chosenSport?.name || 'Football / Soccer',
        segment: (productForm.segment as ProductSegment) || 'match_equipment',
        segmentName: chosenSegment?.name || 'Match & Pitch Equipment',
        imageUrl: primaryImg,
        images: galleryImages,
        price: Number(productForm.price),
        currency: 'UGX',
        stockQuantity: Number(productForm.stockQuantity || 0),
        sku: (productForm.sku || '').trim(),
        isActive: productForm.isActive ?? true,
        brand: (productForm.brand || '').trim(),
        sizes: parsedSizes,
        specs: parsedSpecs,
      };

      const result = await saveShopProduct(prodToSave);

      setProductNotice({
        type: 'success',
        message: result.message || 'Product saved successfully to catalog.',
      });
      setIsEditingProduct(false);
      await loadData();
      notifyCatalogRefresh();
      setTimeout(() => setProductNotice(null), 4500);
    } catch (err) {
      setProductNotice({
        type: 'error',
        message: getReadableErrorMessage(err, 'Failed to save product to Sportech Shop catalog.'),
      });
    } finally {
      setIsSavingProduct(false);
    }
  };

  const confirmDeleteProduct = async () => {
    if (!productToDelete) return;
    if (!hasShopAdmin) {
      setProductNotice({
        type: 'error',
        message: 'Access denied: Sportech Shop Administrator privileges are required.',
      });
      setProductToDelete(null);
      return;
    }
    setIsDeletingProduct(true);
    const targetId = productToDelete.id;
    const targetName = productToDelete.name;

    try {
      await removeShopProduct(targetId);
      setProducts((prev) => prev.filter((p) => p.id !== targetId));
      setProductToDelete(null);
      setProductNotice({
        type: 'success',
        message: `Product "${targetName}" deleted from catalog.`,
      });
      notifyCatalogRefresh();
      await loadData();
      setTimeout(() => setProductNotice(null), 3500);
    } catch (err) {
      setProductToDelete(null);
      setProductNotice({
        type: 'error',
        message: getReadableErrorMessage(err, `Failed to delete "${targetName}" from catalog.`),
      });
    } finally {
      setIsDeletingProduct(false);
    }
  };

  const handleQuickAdjustStock = async (prod: ShopProduct, delta: number) => {
    if (!hasShopAdmin) return;
    const newStock = Math.max(0, prod.stockQuantity + delta);
    try {
      await saveShopProduct({ ...prod, stockQuantity: newStock });
      await loadData();
      notifyCatalogRefresh();
    } catch (err) {
      setProductNotice({
        type: 'error',
        message: getReadableErrorMessage(err, 'Unable to adjust stock quantity.'),
      });
    }
  };

  const handleToggleActive = async (prod: ShopProduct) => {
    if (!hasShopAdmin) return;
    try {
      await saveShopProduct({ ...prod, isActive: !prod.isActive });
      await loadData();
      notifyCatalogRefresh();
    } catch (err) {
      setProductNotice({
        type: 'error',
        message: getReadableErrorMessage(err, 'Unable to toggle product active status.'),
      });
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    newStatus: OrderStatus,
    confirmed = false
  ) => {
    if (!hasShopAdmin) return;
    if (newStatus === 'cancelled' && !confirmed) {
      setOrderToCancel(orderId);
      return;
    }
    try {
      await updateShopOrderFulfillment(orderId, newStatus);
      await loadData();
      setProductNotice({
        type: 'success',
        message: 'Order fulfillment status updated.',
      });
      setTimeout(() => setProductNotice(null), 3000);
    } catch (err) {
      setProductNotice({
        type: 'error',
        message: getReadableErrorMessage(err, 'Unable to update order fulfillment status.'),
      });
    }
  };

  const handleUpdateOrderPayment = async (ord: ShopOrder, paid: boolean) => {
    if (!hasShopAdmin || !ord.id) return;
    const question = paid
      ? `Record that ${ord.customerName} has paid ${formatUGX(ord.totalAmount)} for order ${ord.orderNumber}?`
      : `Mark order ${ord.orderNumber} as not paid again?`;
    if (!window.confirm(question)) return;
    try {
      await updateShopOrderPayment(ord.id, paid ? 'paid' : 'unpaid');
      await loadData();
      setProductNotice({
        type: 'success',
        message: paid ? `Payment recorded for ${ord.orderNumber}.` : `${ord.orderNumber} is marked as not paid.`,
      });
      setTimeout(() => setProductNotice(null), 3000);
    } catch (err) {
      setProductNotice({
        type: 'error',
        message: getReadableErrorMessage(err, 'Unable to record the payment.'),
      });
    }
  };

  const filteredProducts = products.filter((p) => {
    const matchesSport = adminSportFilter === 'all' || p.sport === adminSportFilter;
    const matchesSegment = adminSegmentFilter === 'all' || p.segment === adminSegmentFilter;
    const matchesSearch =
      !searchQuery.trim() ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.brand.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSport && matchesSegment && matchesSearch;
  });

  const filteredOrders = orders.filter((o) => {
    const matchesSearch =
      o.orderNumber.toLowerCase().includes(orderSearch.toLowerCase()) ||
      o.customerName.toLowerCase().includes(orderSearch.toLowerCase()) ||
      o.district.toLowerCase().includes(orderSearch.toLowerCase());
    const matchesFilter = orderStatusFilter === 'all' || o.orderStatus === orderStatusFilter;
    return matchesSearch && matchesFilter && matchesQuickFilter(o, orderQuickFilter);
  });

  const quickFilters: Array<{ id: typeof orderQuickFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'handle', label: 'To handle' },
    { id: 'unpaid', label: 'Not paid yet' },
    { id: 'paid', label: 'Paid' },
    { id: 'cancelled', label: 'Cancelled' },
  ];

  const renderPaymentControl = (ord: ShopOrder) => (
    <div className="flex flex-col items-start gap-1">
      <span
        className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
          ord.paymentStatus === 'paid'
            ? 'bg-[#EDF7F0] text-[#16803C] border-[#BBF7D0]'
            : 'bg-stone-100 text-stone-600 border-stone-200'
        }`}
      >
        {shopPaymentShortLabel(ord)}
      </span>
      {ord.orderStatus !== 'cancelled' && ord.paymentStatus !== 'refunded' && !(ord.paymentStatus === 'paid' && ord.paymentMethod === 'pesapal') && (
        <button
          type="button"
          onClick={() => handleUpdateOrderPayment(ord, ord.paymentStatus !== 'paid')}
          className="text-[11px] font-semibold text-[#245BFF] hover:underline cursor-pointer"
        >
          {ord.paymentStatus === 'paid' ? 'Undo' : 'Mark as paid'}
        </button>
      )}
    </div>
  );

  const renderStatusSelect = (ord: ShopOrder) => (
    <select
      value={ord.orderStatus}
      disabled={ord.orderStatus === 'cancelled'}
      aria-label={`Status of order ${ord.orderNumber}`}
      onChange={(e) =>
        handleUpdateOrderStatus(
          ord.id || '',
          e.target.value as OrderStatus
        )
      }
      className={`text-xs py-1 px-2 rounded-md font-semibold cursor-pointer border ${
        ord.orderStatus === 'delivered'
          ? 'bg-[#EDF7F0] text-[#16803C] border-[#BBF7D0]'
          : ord.orderStatus === 'cancelled'
          ? 'bg-stone-100 text-stone-500 border-stone-200 cursor-not-allowed'
          : ord.orderStatus === 'dispatched'
          ? 'bg-[#EEF3FF] text-[#245BFF] border-blue-200'
          : 'bg-amber-50 text-amber-800 border-amber-200'
      }`}
    >
      <option value="pending">Pending</option>
      <option value="confirmed">Confirmed</option>
      <option value="processing">Processing</option>
      <option value="dispatched">Dispatched</option>
      <option value="delivered">Delivered</option>
      <option value="cancelled">Cancelled</option>
    </select>
  );

  const renderTabBody = () => (
    <div className="space-y-6">
      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs">
              <p className="text-xs font-medium text-slate-500">Paid sales</p>
              <p className="text-xl font-black text-[#111111] tabular-nums mt-1">
                {formatUGX(paidSales)}
              </p>
              <p className="text-[11px] text-[#16803C] mt-1 flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                <span>
                  {paidOrders.length} paid {paidOrders.length === 1 ? 'order' : 'orders'}
                </span>
              </p>
            </div>
            <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs">
              <p className="text-xs font-medium text-slate-500">Waiting for payment</p>
              <p className="text-xl font-black text-[#111111] tabular-nums mt-1">
                {formatUGX(unpaidValue)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {unpaidOrders.length} {unpaidOrders.length === 1 ? 'order' : 'orders'} to collect on delivery or pickup
              </p>
            </div>
            <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs">
              <p className="text-xs font-medium text-slate-500">Orders to handle</p>
              <p className="text-xl font-black text-[#245BFF] tabular-nums mt-1">{toHandleCount}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Waiting, confirmed or being prepared · {activeProducts.length} products on sale in{' '}
                {sportsWithProducts} {sportsWithProducts === 1 ? 'sport' : 'sports'}
              </p>
            </div>
            <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs">
              <p className="text-xs font-medium text-slate-500">Running low</p>
              <p className="text-xl font-black text-[#D92D20] tabular-nums mt-1">
                {lowStockProducts.length} items
              </p>
              <p className="text-[11px] text-[#D92D20] mt-1">10 or fewer left in stock</p>
            </div>
          </div>

          <div className="p-5 bg-[#FAF8F5] border border-stone-200 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-[#111111] text-sm">Quick actions</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Add products, change prices, restock, or work through orders.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('products');
                  handleStartAddProduct();
                }}
                className="btn-primary text-xs py-2 px-4 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add product</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderQuickFilter('handle');
                  setActiveTab('orders');
                }}
                className="btn-secondary text-xs py-2 px-4 cursor-pointer"
              >
                <span>Orders to handle</span>
              </button>
            </div>
          </div>

          {lowStockProducts.length > 0 && (
            <div className="space-y-3">
              <h4 className="font-bold text-sm text-slate-700 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Running low</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {lowStockProducts.slice(0, 6).map((lp) => (
                  <div
                    key={lp.id}
                    className="p-3 bg-white border border-stone-200 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#111111] wrap-break-word">{lp.name}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {lp.sportName.split('/')[0]} · {lp.brand}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#D92D20] tabular-nums">
                        {lp.stockQuantity} left
                      </span>
                      <button
                        type="button"
                        onClick={() => handleQuickAdjustStock(lp, 5)}
                        className="px-2 py-1 bg-[#EEF3FF] text-[#245BFF] hover:bg-blue-100 rounded text-[11px] font-bold cursor-pointer"
                        title="Restock +5"
                      >
                        +5
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PRODUCTS CRUD TAB */}
      {activeTab === 'products' && (
        <div className="space-y-5">
          {productNotice && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                productNotice.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {productNotice.type === 'error' ? (
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                ) : (
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <span>{productNotice.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setProductNotice(null)}
                className="p-1 hover:bg-black/5 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isEditingProduct ? (
            <form
              onSubmit={handleSaveProduct}
              className="p-5 bg-white border border-[#245BFF] rounded-2xl space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                <h3 className="font-bold text-[#111111] text-sm">
                  {productForm.id ? 'Edit Athletic Product' : 'Add New Sports Equipment'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsEditingProduct(false)}
                  className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={productForm.name || ''}
                    onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                    placeholder="e.g. Apex Match Pro Boots"
                    className="w-full bg-[#FAF8F5] border border-stone-200 rounded-lg p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Brand Name</label>
                  <input
                    type="text"
                    value={productForm.brand || ''}
                    onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })}
                    placeholder="e.g. Sportech Pro"
                    className="w-full bg-[#FAF8F5] border border-stone-200 rounded-lg p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">SKU Reference</label>
                  <input
                    type="text"
                    value={productForm.sku || ''}
                    onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                    placeholder="e.g. SPT-FTB-01"
                    className="w-full bg-[#FAF8F5] border border-stone-200 rounded-lg p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Sport Discipline *</label>
                  <select
                    value={productForm.sport || 'football'}
                    onChange={(e) => {
                      const val = e.target.value as SportCategory;
                      const sp = ourShopSports.find((s) => s.id === val);
                      setProductForm({
                        ...productForm,
                        sport: val,
                        sportName: sp?.name || 'Football / Soccer',
                      });
                    }}
                    className="w-full bg-[#FAF8F5] border border-stone-200 rounded-lg p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none cursor-pointer"
                  >
                    {ourShopSports.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">
                    Equipment Segment *
                  </label>
                  <select
                    value={productForm.segment || 'match_equipment'}
                    onChange={(e) => {
                      const val = e.target.value as ProductSegment;
                      const sg = SEGMENTS_LIST.find((s) => s.id === val);
                      setProductForm({
                        ...productForm,
                        segment: val,
                        segmentName: sg?.name || 'Match & Pitch Equipment',
                      });
                    }}
                    className="w-full bg-[#FAF8F5] border border-stone-200 rounded-lg p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none cursor-pointer"
                  >
                    {SEGMENTS_LIST.map((sg) => (
                      <option key={sg.id} value={sg.id}>
                        {sg.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Price in UGX *</label>
                  <input
                    type="number"
                    required
                    value={productForm.price || ''}
                    onChange={(e) =>
                      setProductForm({ ...productForm, price: Number(e.target.value) })
                    }
                    placeholder="250000"
                    className="w-full bg-[#FAF8F5] border border-stone-200 rounded-lg p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Stock Quantity *</label>
                  <input
                    type="number"
                    required
                    value={productForm.stockQuantity ?? ''}
                    onChange={(e) =>
                      setProductForm({ ...productForm, stockQuantity: Number(e.target.value) })
                    }
                    placeholder="20"
                    className="w-full bg-[#FAF8F5] border border-stone-200 rounded-lg p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="pt-2">
                <ShopProductImageManager
                  primaryImage={productForm.imageUrl || ''}
                  images={productForm.images || []}
                  sport={productForm.sport}
                  onChangePrimary={(url) => setProductForm({ ...productForm, imageUrl: url })}
                  onChangeImages={(imgs) => {
                    const primary = imgs.includes(productForm.imageUrl || '')
                      ? productForm.imageUrl || imgs[0] || ''
                      : imgs[0] || '';
                    setProductForm({
                      ...productForm,
                      images: imgs,
                      imageUrl: primary,
                    });
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">
                    Available Sizes (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={sizesInput}
                    onChange={(e) => setSizesInput(e.target.value)}
                    placeholder="e.g. 40, 41, 42, 43, 44 or S, M, L, XL"
                    className="w-full bg-[#FAF8F5] border border-stone-200 rounded-lg p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">
                    Technical Specifications (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={specsInput}
                    onChange={(e) => setSpecsInput(e.target.value)}
                    placeholder="e.g. Competition Grade, Moulded Studs, Waterproof Upper"
                    className="w-full bg-[#FAF8F5] border border-stone-200 rounded-lg p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block text-slate-600 mb-1 font-medium">
                  Product Description
                </label>
                <textarea
                  rows={3}
                  value={productForm.description || ''}
                  onChange={(e) =>
                    setProductForm({ ...productForm, description: e.target.value })
                  }
                  placeholder="Detailed athletic specifications, fit notes, and recommended usage..."
                  className="w-full bg-[#FAF8F5] border border-stone-200 rounded-lg p-2.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productForm.isActive ?? true}
                    onChange={(e) =>
                      setProductForm({ ...productForm, isActive: e.target.checked })
                    }
                    className="w-4 h-4 text-[#245BFF] rounded"
                  />
                  <span>Active for Customer Purchases</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingProduct(false)}
                    className="btn-secondary px-4 py-2 text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingProduct}
                    className="btn-primary px-5 py-2 text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isSavingProduct ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving Gear...</span>
                      </>
                    ) : (
                      <span>Save Product</span>
                    )}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleStartAddProduct}
                    className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add product</span>
                  </button>

                  <select
                    value={adminSportFilter}
                    onChange={(e) => setAdminSportFilter(e.target.value)}
                    className="text-xs bg-[#FAF8F5] border border-stone-200 rounded-lg px-2.5 py-2 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Sports</option>
                    {ourShopSports.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={adminSegmentFilter}
                    onChange={(e) => setAdminSegmentFilter(e.target.value)}
                    className="text-xs bg-[#FAF8F5] border border-stone-200 rounded-lg px-2.5 py-2 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Segments</option>
                    {SEGMENTS_LIST.map((sg) => (
                      <option key={sg.id} value={sg.id}>
                        {sg.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative w-full sm:w-60">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search product, SKU..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-[#FAF8F5] text-xs text-[#111111] placeholder:text-slate-400 pl-8 pr-3 py-2 rounded-lg border border-stone-200 focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="border border-stone-200 rounded-2xl overflow-x-auto bg-white shadow-2xs">
                <table className="w-full text-left text-xs min-w-[680px]">
                  <thead className="bg-[#FAF8F5] border-b border-stone-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3">Discipline &amp; Range</th>
                      <th className="py-2.5 px-3 text-right">Price (UGX)</th>
                      <th className="py-2.5 px-3 text-center">Stock</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredProducts.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          No products match your filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredProducts.map((p) => (
                        <tr key={p.id} className="hover:bg-stone-50/80 transition-colors">
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2.5">
                              {p.imageUrl ? (
                                <img
                                  src={p.imageUrl}
                                  alt={p.name}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-9 object-cover rounded-md border border-stone-200 shrink-0"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-md border border-stone-200 bg-stone-100 shrink-0 flex items-center justify-center text-slate-400">
                                  <Package className="w-4 h-4" />
                                </div>
                              )}
                              <div>
                                <p className="font-bold text-[#111111] wrap-break-word">{p.name}</p>
                                <p className="text-[10px] text-slate-400 font-mono">
                                  {p.brand} · {p.sku}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-slate-700 block">
                              {p.sportName.split('/')[0]}
                            </span>
                            <span className="text-[11px] text-slate-500">{p.segmentName}</span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-[#111111] tabular-nums">
                            {formatUGX(p.price)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleQuickAdjustStock(p, -1)}
                                className="w-5 h-5 rounded bg-stone-100 hover:bg-stone-200 text-slate-700 text-xs flex items-center justify-center cursor-pointer"
                                title="Subtract 1"
                              >
                                -
                              </button>
                              <span
                                className={`font-mono font-bold tabular-nums min-w-6 text-center ${
                                  p.stockQuantity === 0
                                    ? 'text-[#D92D20]'
                                    : p.stockQuantity <= 5
                                    ? 'text-amber-700'
                                    : 'text-[#16803C]'
                                }`}
                              >
                                {p.stockQuantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleQuickAdjustStock(p, 1)}
                                className="w-5 h-5 rounded bg-stone-100 hover:bg-stone-200 text-slate-700 text-xs flex items-center justify-center cursor-pointer"
                                title="Add 1"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(p)}
                              title={p.isActive ? 'On sale: press to hide from the Shop' : 'Hidden: press to put on sale'}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                p.isActive && p.stockQuantity > 0
                                  ? 'bg-[#EDF7F0] text-[#16803C]'
                                  : p.isActive
                                  ? 'bg-stone-100 text-stone-600 border border-stone-300'
                                  : 'bg-stone-100 text-slate-500'
                              }`}
                            >
                              {!p.isActive ? 'Hidden' : p.stockQuantity > 0 ? 'On sale' : 'Sold out'}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleStartEditProduct(p)}
                                className="p-1.5 text-slate-500 hover:text-[#245BFF] hover:bg-blue-50 rounded transition-colors cursor-pointer"
                                title="Edit product"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setProductToDelete(p)}
                                className="p-1.5 text-slate-500 hover:text-[#D92D20] hover:bg-red-50 rounded transition-colors cursor-pointer"
                                title="Delete product"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* ORDERS MANAGEMENT TAB */}
      {activeTab === 'reports' && <ShopSalesReports orders={orders} />}

      {activeTab === 'payments' && <AdminPaymentsPanel service="shop" />}

      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Quick order filters">
            {quickFilters.map((qf) => {
              const count = orders.filter((o) => matchesQuickFilter(o, qf.id)).length;
              const active = orderQuickFilter === qf.id;
              return (
                <button
                  key={qf.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setOrderQuickFilter(qf.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#245BFF] text-white border-[#245BFF]'
                      : 'bg-white text-slate-700 border-stone-200 hover:border-[#245BFF]'
                  }`}
                >
                  {qf.label} <span className={active ? 'text-white/80' : 'text-slate-400'}>({count})</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-semibold">Status:</span>
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="text-xs bg-[#FAF8F5] border border-stone-200 rounded-lg px-2.5 py-1.5 text-[#111111] focus:bg-white focus:border-[#245BFF] focus:outline-none cursor-pointer"
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="processing">Processing</option>
                <option value="dispatched">Dispatched</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search order ref, customer..."
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                className="w-full bg-[#FAF8F5] text-xs text-[#111111] placeholder:text-slate-400 pl-8 pr-3 py-1.5 rounded-lg border border-stone-200 focus:bg-white focus:border-[#245BFF] focus:outline-none"
              />
            </div>
          </div>

          <ul className="md:hidden space-y-3" aria-label="Orders">
            {filteredOrders.length === 0 ? (
              <li className="py-8 text-center text-xs text-slate-400 bg-white border border-stone-200 rounded-2xl">
                No orders found.
              </li>
            ) : (
              filteredOrders.map((ord) => (
                <li key={ord.id} className="p-4 bg-white border border-stone-200 rounded-2xl space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono font-bold text-[#111111]">{ord.orderNumber}</p>
                      <p className="text-[10px] text-slate-400 font-mono">{formatShopDate(ord.createdAt)}</p>
                    </div>
                    <p className="font-black text-[#111111] tabular-nums">{formatUGX(ord.totalAmount)}</p>
                  </div>
                  <div>
                    <p className="font-bold text-[#111111]">
                      {ord.customerName} <span className="font-mono font-normal text-slate-500">· {ord.customerPhone}</span>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {ord.fulfillmentType === 'pickup'
                        ? `Pickup: ${ord.pickupLocationName || 'pickup point'}`
                        : `${ord.district} · ${ord.deliveryAddress}`}
                    </p>
                  </div>
                  <div className="flex items-end justify-between gap-3 pt-2 border-t border-stone-100">
                    {renderPaymentControl(ord)}
                    {renderStatusSelect(ord)}
                  </div>
                </li>
              ))
            )}
          </ul>

          <div className="hidden md:block border border-stone-200 rounded-2xl overflow-x-auto bg-white shadow-2xs">
            <table className="w-full text-left text-xs min-w-[720px]">
              <thead className="bg-[#FAF8F5] border-b border-stone-200 text-slate-600 font-bold text-[11px]">
                <tr>
                  <th className="py-2.5 px-3">Order &amp; Date</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Delivery</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3">Payment</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No orders found.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-stone-50/80 transition-colors">
                      <td className="py-3 px-3">
                        <span className="font-mono font-bold text-[#111111] tabular-nums block">
                          {ord.orderNumber}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {formatShopDate(ord.createdAt)}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-[#111111] block">{ord.customerName}</span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {ord.customerPhone}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        {ord.fulfillmentType === 'pickup' ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 font-bold text-[#245BFF] bg-[#EEF3FF] border border-blue-200 px-1.5 py-0.5 rounded text-[10px] uppercase">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span>Pickup</span>
                            </span>
                            <span className="font-bold text-[#111111] block text-xs mt-0.5">
                              {ord.pickupLocationName || 'Sportech Collection Hub'}
                            </span>
                            <span className="text-[10px] text-slate-500 wrap-break-word">
                              {ord.pickupLocationAddress || 'Customer Self-Collection'}
                            </span>
                          </div>
                        ) : (
                          <div>
                            <span className="font-semibold text-slate-700 block">
                              {ord.district}
                            </span>
                            <span className="text-[11px] text-slate-500 wrap-break-word">
                              {ord.deliveryAddress}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-black text-[#111111] tabular-nums">
                        {formatUGX(ord.totalAmount)}
                      </td>
                      <td className="py-3 px-3">
                        {renderPaymentControl(ord)}
                      </td>
                      <td className="py-3 px-3">
                        {renderStatusSelect(ord)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PICKUP POINTS TAB */}
      {activeTab === 'pickup_points' && <ShopPickupLocationsManager />}

      {/* HOME CMS TAB */}
      {activeTab === 'home_cms' && (
        <ShopHomePageCMS
          content={homeForm}
          onSave={handleSaveHomeCMS}
          onReset={handleResetHomeDefaults}
          isSaving={isSavingHome}
          successMessage={homeSuccessMessage}
        />
      )}

      {/* ABOUT & CONTACT CMS TAB */}
      {activeTab === 'content' && (
        <div className="space-y-6">
          {cmsSuccessMessage && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center justify-between text-xs font-semibold">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>{cmsSuccessMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setCmsSuccessMessage(null)}
                className="p-1 hover:bg-black/5 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCmsSection('about')}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                  cmsSection === 'about'
                    ? 'bg-[#245BFF] text-white border-[#245BFF]'
                    : 'bg-white text-slate-600 border-stone-200 hover:text-slate-900'
                }`}
              >
                About Us Content
              </button>
              <button
                type="button"
                onClick={() => setCmsSection('contact')}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                  cmsSection === 'contact'
                    ? 'bg-[#245BFF] text-white border-[#245BFF]'
                    : 'bg-white text-slate-600 border-stone-200 hover:text-slate-900'
                }`}
              >
                Contact &amp; Showroom Details
              </button>
            </div>

            {!confirmingCmsReset ? (
              <button
                type="button"
                onClick={() => setConfirmingCmsReset(true)}
                className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Content</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl text-xs">
                <span className="font-semibold text-red-800">Clear About &amp; Contact?</span>
                <button
                  type="button"
                  onClick={handleConfirmResetCMSDefaults}
                  className="px-2.5 py-1 bg-red-600 text-white rounded font-bold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingCmsReset(false)}
                  className="px-2 py-1 bg-white text-slate-600 border border-stone-200 rounded font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {cmsSection === 'about' && (
            <form
              onSubmit={handleSaveAboutCMS}
              className="space-y-5 bg-white p-6 rounded-2xl border border-stone-200"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Hero Title
                </label>
                <input
                  type="text"
                  required
                  value={aboutForm.heroTitle}
                  onChange={(e) => setAboutForm({ ...aboutForm, heroTitle: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Hero Subtitle / Value Proposition
                </label>
                <textarea
                  rows={2}
                  required
                  value={aboutForm.heroSubtitle}
                  onChange={(e) => setAboutForm({ ...aboutForm, heroSubtitle: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Our Story &amp; Origins in Uganda
                </label>
                <textarea
                  rows={4}
                  required
                  value={aboutForm.story}
                  onChange={(e) => setAboutForm({ ...aboutForm, story: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Mission Statement
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={aboutForm.mission}
                    onChange={(e) => setAboutForm({ ...aboutForm, mission: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Vision Statement
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={aboutForm.vision}
                    onChange={(e) => setAboutForm({ ...aboutForm, vision: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Showroom &amp; Testing Facility Location
                  </label>
                  <input
                    type="text"
                    required
                    value={aboutForm.facilityLocation}
                    onChange={(e) =>
                      setAboutForm({ ...aboutForm, facilityLocation: e.target.value })
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Facility Description
                  </label>
                  <input
                    type="text"
                    required
                    value={aboutForm.facilityDescription}
                    onChange={(e) =>
                      setAboutForm({ ...aboutForm, facilityDescription: e.target.value })
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Key Metrics &amp; Badges
                </label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <span className="text-[11px] text-slate-500 font-semibold">Disciplines:</span>
                    <input
                      type="text"
                      value={aboutForm.stats.disciplines}
                      onChange={(e) =>
                        setAboutForm({
                          ...aboutForm,
                          stats: { ...aboutForm.stats, disciplines: e.target.value },
                        })
                      }
                      className="w-full text-xs px-3 py-2 rounded-lg border border-stone-200 mt-1"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 font-semibold">
                      Athletes Equipped:
                    </span>
                    <input
                      type="text"
                      value={aboutForm.stats.athletesEquipped}
                      onChange={(e) =>
                        setAboutForm({
                          ...aboutForm,
                          stats: { ...aboutForm.stats, athletesEquipped: e.target.value },
                        })
                      }
                      className="w-full text-xs px-3 py-2 rounded-lg border border-stone-200 mt-1"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 font-semibold">
                      Fulfillment Rate:
                    </span>
                    <input
                      type="text"
                      value={aboutForm.stats.fulfillmentRate}
                      onChange={(e) =>
                        setAboutForm({
                          ...aboutForm,
                          stats: { ...aboutForm.stats, fulfillmentRate: e.target.value },
                        })
                      }
                      className="w-full text-xs px-3 py-2 rounded-lg border border-stone-200 mt-1"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 font-semibold">
                      Genuine Guarantee:
                    </span>
                    <input
                      type="text"
                      value={aboutForm.stats.genuineGuarantee}
                      onChange={(e) =>
                        setAboutForm({
                          ...aboutForm,
                          stats: { ...aboutForm.stats, genuineGuarantee: e.target.value },
                        })
                      }
                      className="w-full text-xs px-3 py-2 rounded-lg border border-stone-200 mt-1"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-stone-100 flex justify-end">
                <button
                  type="submit"
                  className="btn-primary px-6 py-2.5 text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save About Us Changes</span>
                </button>
              </div>
            </form>
          )}

          {cmsSection === 'contact' && (
            <form
              onSubmit={handleSaveContactCMS}
              className="space-y-5 bg-white p-6 rounded-2xl border border-stone-200"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Primary Telephone
                  </label>
                  <input
                    type="text"
                    required
                    value={contactForm.phone}
                    onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Secondary Telephone
                  </label>
                  <input
                    type="text"
                    value={contactForm.secondaryPhone}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, secondaryPhone: e.target.value })
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    WhatsApp Number (Digits only, country code + number)
                  </label>
                  <input
                    type="text"
                    required
                    value={contactForm.whatsappNumber}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, whatsappNumber: e.target.value })
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    WhatsApp Display Label
                  </label>
                  <input
                    type="text"
                    required
                    value={contactForm.whatsappDisplay}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, whatsappDisplay: e.target.value })
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Customer Support Email
                  </label>
                  <input
                    type="email"
                    required
                    value={contactForm.supportEmail}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, supportEmail: e.target.value })
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Orders &amp; Wholesale Email
                  </label>
                  <input
                    type="email"
                    required
                    value={contactForm.ordersEmail}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, ordersEmail: e.target.value })
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Physical Showroom / Dispatch Address
                  </label>
                  <input
                    type="text"
                    required
                    value={contactForm.physicalAddress}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, physicalAddress: e.target.value })
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    City / Country
                  </label>
                  <input
                    type="text"
                    required
                    value={`${contactForm.city}, ${contactForm.country}`}
                    onChange={(e) => {
                      const parts = e.target.value.split(',');
                      setContactForm({
                        ...contactForm,
                        city: parts[0]?.trim() || contactForm.city,
                        country: parts[1]?.trim() || contactForm.country,
                      });
                    }}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Weekday Hours
                  </label>
                  <input
                    type="text"
                    required
                    value={contactForm.openingHoursWeekdays}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, openingHoursWeekdays: e.target.value })
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Saturday Hours
                  </label>
                  <input
                    type="text"
                    required
                    value={contactForm.openingHoursSaturdays}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, openingHoursSaturdays: e.target.value })
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Sunday Hours
                  </label>
                  <input
                    type="text"
                    required
                    value={contactForm.openingHoursSundays}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, openingHoursSundays: e.target.value })
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Pick-up Instructions &amp; Hub Details
                </label>
                <textarea
                  rows={2}
                  required
                  value={contactForm.pickupInstructions}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, pickupInstructions: e.target.value })
                  }
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none resize-none"
                />
              </div>

              <div className="pt-4 border-t border-stone-100 flex justify-end">
                <button
                  type="submit"
                  className="btn-primary px-6 py-2.5 text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Contact Us Changes</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* HELP CENTER CMS TAB */}
      {activeTab === 'help_center' && <ShopHelpCenterCMS />}
    </div>
  );

  const cancelledOrder = orders.find((o) => o.id === orderToCancel);
  const cancelOrderModal = (
    <ConfirmDialogModal
      isOpen={Boolean(orderToCancel)}
      serviceName="Sportech Shop"
      topic="Cancel order"
      title="Cancel this order?"
      message={`${
        cancelledOrder ? `Order ${cancelledOrder.orderNumber} of ${cancelledOrder.customerName}` : 'This order'
      } will be cancelled. Its items go back into stock, the customer is told by email, and it cannot be reopened.`}
      confirmLabel="Yes, cancel the order"
      cancelLabel="Keep the order"
      isProcessing={cancellingOrder}
      onConfirm={async () => {
        if (!orderToCancel) return;
        setCancellingOrder(true);
        await handleUpdateOrderStatus(orderToCancel, 'cancelled', true);
        setCancellingOrder(false);
        setOrderToCancel(null);
      }}
      onClose={() => {
        if (!cancellingOrder) setOrderToCancel(null);
      }}
    />
  );

  const deleteConfirmationModal = productToDelete && (
    <div className="fixed inset-0 z-[70] overflow-y-auto">
      <div
        onClick={() => !isDeletingProduct && setProductToDelete(null)}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
      />
      <div className="min-h-screen px-4 text-center flex items-center justify-center p-4">
        <div className="inline-block w-full max-w-md my-8 text-left align-middle bg-white border border-stone-200 shadow-2xl rounded-2xl overflow-hidden relative p-6">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-red-100 text-[#D92D20] flex items-center justify-center shrink-0 border border-red-200">
              <Trash2 className="w-5 h-5 text-[#D92D20]" />
            </div>
            <div className="space-y-1.5 flex-1 min-w-0">
              <h3 className="font-bold text-slate-900 text-base">Delete Store Product?</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Are you sure you want to remove{' '}
                <strong className="text-slate-900">{productToDelete.name}</strong> from your store
                catalog? This action cannot be undone.
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5 pt-4 border-t border-stone-100">
            <button
              type="button"
              disabled={isDeletingProduct}
              onClick={() => setProductToDelete(null)}
              className="btn-secondary px-4 py-2 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeletingProduct}
              onClick={confirmDeleteProduct}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              {isDeletingProduct ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Removing...</span>
                </>
              ) : (
                <span>Delete Product</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  // EMBEDDED MODE (inside Sportech Innovations Admin Console)
  if (embedded) {
    return (
      <div className="space-y-6 text-[#111111]">
        <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs">
          <div className="flex items-center gap-3">
            <SportechShopLogo variant="light" size="sm" />
            <div>
              <h2 className="text-lg font-bold text-[#111111]">
                Sportech Shop Inventory, Orders &amp; Store CMS
              </h2>
              <p className="text-xs text-slate-500">
                Manage gear inventory, pickup depots, and storefront banners.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadData}
            className="btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 self-start lg:self-auto cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync Store Data</span>
          </button>
        </div>

        {/* Horizontal Sub-Tab Bar */}
        <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-stone-200">
          {SHOP_ADMIN_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#245BFF] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-[#FAF8F5] hover:text-[#111111]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.id === 'orders' && pendingOrders > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-white text-[#245BFF]' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {pendingOrders}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div>{renderTabBody()}</div>
        {deleteConfirmationModal}
        {cancelOrderModal}
      </div>
    );
  }

  // MODAL MODE (opened from inside Sportech Shop storefront)
  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-900/65 backdrop-blur-xs text-[#111111]">
      <div className="w-full max-w-[1400px] h-[94vh] bg-[#FAF8F5] border border-stone-200 rounded-2xl shadow-2xl flex overflow-hidden relative">
        {/* Left Navigation Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-stone-200 flex flex-col justify-between transition-transform duration-300 md:static md:translate-x-0 ${
            mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}
        >
          <div className="p-4 space-y-5 overflow-y-auto">
            <div className="flex items-center justify-between">
              <SportechShopLogo variant="light" size="sm" onClick={() => setActiveTab('overview')} />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="md:hidden p-1.5 text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="space-y-1">
              {SHOP_ADMIN_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#EEF3FF] text-[#245BFF]'
                        : 'text-slate-600 hover:bg-stone-50 hover:text-[#111111]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      {tab.icon}
                      <span>{tab.label}</span>
                    </span>
                    {tab.id === 'orders' && pendingOrders > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                        {pendingOrders}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="p-4 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary w-full py-2 text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Return to Storefront</span>
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <div className="bg-white border-b border-stone-200 px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Shop admin sections"
                className="md:hidden p-2 rounded-lg border border-stone-200 text-slate-600"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h2 className="font-bold text-base text-[#111111] min-w-0 wrap-break-word">
                  {SHOP_ADMIN_TABS.find((t) => t.id === activeTab)?.label || 'Shop Management'}
                </h2>
                <p className="text-[11px] text-slate-500 min-w-0 wrap-break-word">
                  Shop admin
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={loadData}
                className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-stone-100 rounded-lg cursor-pointer"
                  aria-label="Close store admin"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">{renderTabBody()}</div>
        </div>
      </div>

      {deleteConfirmationModal}
      {cancelOrderModal}
    </div>
  );
};
