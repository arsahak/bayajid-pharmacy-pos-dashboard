"use client";

import { createCustomer, getAllCustomers } from "@/app/actions/customers";
import { getPosCatalog } from "@/app/actions/product";
import { createSale } from "@/app/actions/sales";
import { getInvoiceDetails } from "@/app/actions/settings";
import { getAllStores } from "@/app/actions/stores";
import { loadCatalog, RawPosProduct, saveCatalog } from "@/lib/posCatalogCache";
import { DEFAULT_SHOP, ShopDetails } from "@/lib/shopDetails";
import { useSidebar } from "@/lib/SidebarContext";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { io } from "socket.io-client";
import { InvoiceModal } from "./InvoiceModal";
import { rackText } from "@/lib/rack";
import { POSCart } from "./POSCart";
import { POSHeader } from "./POSHeader";
import { POSProducts } from "./POSProducts";
import { SourcedItemModal } from "./SourcedItemModal";
import { CartItem, Customer, HeldOrder, Invoice, Product } from "./types";


// Map a backend product to the POS Product shape
const transformPosProduct = (p: Record<string, any>): Product => {
  return {
    id: p._id,
    name: p.name,
    price: p.price || 0,
    cost: p.cost,
    discountPrice: p.discountPrice,
    discountPercentage: p.discountPercentage,
    category: p.category || "General",
    stock: p.stock || 0,
    sku: p.sku || "",
    barcode: p.barcode || p.sku || "",
    isPrescription: p.isPrescription || false,
    isControlled: p.isControlled || false,
    genericName: p.genericName,
    dosage: p.dosage,
    strength: p.strength,
    unit: p.unit || "pcs",
    manufacturer: p.manufacturer,
    hasExpiry: p.hasExpiry,
    expiryDate: p.expiryDate,
    batchNumber: p.batchNumber,
    isLowStock: p.stock <= (p.reorderLevel || 10),
    reorderLevel: p.reorderLevel,
    image: p.mainImage?.thumbUrl || p.mainImage?.url,
    shelf: rackText(p.location),
  };
};

const PointOFSaleDetilasPage = () => {
  const { isDarkMode } = useSidebar();

  // Search & Products
  const [showSourcedItemModal, setShowSourcedItemModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [barcodeInput, setBarcodeInput] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  // Cart
  const [cart, setCart] = useState<CartItem[]>([]);
  const [itemDiscount, setItemDiscount] = useState<{ [key: string]: number }>(
    {}
  );

  // Customer
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null
  );
  const [customerPhone, setCustomerPhone] = useState("");
  const [showCustomerInput, setShowCustomerInput] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerSuggestions, setCustomerSuggestions] = useState<Customer[]>(
    []
  );
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearchingCustomer, setIsSearchingCustomer] = useState(false);

  // Modals
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showHeldOrdersModal, setShowHeldOrdersModal] = useState(false);
  const [showHoldOrderModal, setShowHoldOrderModal] = useState(false);

  // Payment
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card">("cash");
  const [receivedAmount, setReceivedAmount] = useState("");
  // Extra cash kept from the change (e.g. no ৳5 coin to give back)
  const [extraCharge, setExtraCharge] = useState<number>(0);
  const [appliedDiscount, setAppliedDiscount] = useState<number>(0);
  const [discountType, setDiscountType] = useState<"percent" | "fixed">(
    "percent"
  );

  // Orders
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([]);
  const [holdOrderNote, setHoldOrderNote] = useState("");
  const [lastInvoice, setLastInvoice] = useState<Invoice | null>(null);

  // Store
  const [storeId, setStoreId] = useState<string>("");
  const [storeName, setStoreName] = useState<string>("");
  const [shop, setShop] = useState<ShopDetails>(DEFAULT_SHOP);

  // UI State
  const [scannerActive, setScannerActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showInvoiceAfterSale, setShowInvoiceAfterSale] = useState(true);
  const [showCashChangeOnInvoice, setShowCashChangeOnInvoice] = useState(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("showCashChangeOnInvoice");
      return stored !== null ? stored === "true" : true;
    }
    return true;
  });

  // Refs
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const cashInputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);

  // ==================== CALLBACKS ====================

  const handleBarcodeScanned = useCallback(
    (barcode: string) => {
      if (!barcode.trim()) return;
      
      const product = products.find(
        (p) => p.barcode === barcode || p.sku === barcode
      );
      if (product) {
        if (product.stock <= 0) {
          toast.error("Out of stock!");
          setBarcodeInput("");
          barcodeInputRef.current?.focus();
          return;
        }

        const existingItem = cart.find((item) => item.id === product.id);

        if (existingItem) {
          if (existingItem.quantity >= product.stock) {
            toast.error("Insufficient stock!");
            setBarcodeInput("");
            barcodeInputRef.current?.focus();
            return;
          }
          setCart(
            cart.map((item) =>
              item.id === product.id
                ? { 
                    ...item, 
                    quantity: item.quantity + 1,
                    subtotal: (item.quantity + 1) * item.price
                  }
                : item
            )
          );
          toast.success(`${product.name} (${existingItem.quantity + 1})`, {
            icon: '✓',
            duration: 2000,
          });
        } else {
          setCart([
            ...cart,
            {
              ...product,
              quantity: 1,
              subtotal: product.price,
              discount: 0,
            },
          ]);
          toast.success(`✓ ${product.name} added`, {
            duration: 2000,
          });
        }
        setBarcodeInput("");
        // Refocus barcode input for next scan
        setTimeout(() => {
          barcodeInputRef.current?.focus();
        }, 100);
      } else {
        toast.error("Product not found");
        setBarcodeInput("");
        barcodeInputRef.current?.focus();
      }
    },
    [products, cart]
  );

  // Removed handleCheckout - payment is now inline in cart

  // ==================== EFFECTS ====================

  // Fetch store on mount
  useEffect(() => {
    const fetchStore = async () => {
      try {
        const result = await getAllStores({ limit: 1 });
        if (result.success && result.data?.stores?.length > 0) {
          const store = result.data.stores[0];
          setStoreId(store._id);
          setStoreName(store.name || "Pharmacy");
        } else {
          // Fixed id: React Strict Mode runs this effect twice in dev, show it once
          toast.error("Store not configured!", { id: "pos-store-error" });
        }
      } catch (error) {
        console.error("Store fetch error:", error);
        toast.error("Failed to load store info", { id: "pos-store-error" });
      }
    };
    fetchStore();
    // Shop details from Settings; anything not saved there keeps its default
    getInvoiceDetails()
      .then((saved) => setShop({ ...DEFAULT_SHOP, ...saved }))
      .catch((error) => console.error("Invoice details error:", error));
  }, []);

  // Products: shown instantly from the browser cache, then only changed products
  // are fetched from the backend. The backend signals every product change
  // (sale, stock adjustment, edit, delete) over Socket.IO and we re-sync.
  const productMapRef = useRef<Map<string, RawPosProduct>>(new Map());
  const sinceRef = useRef<string | null>(null);
  const syncStateRef = useRef({ running: false, again: false });

  const showProducts = useCallback(() => {
    const list = [...productMapRef.current.values()]
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      )
      .map(transformPosProduct);
    setProducts(list);
    setCategories(
      ([...new Set(list.map((p) => p.category))].filter(Boolean) as string[]).sort()
    );
  }, []);

  const syncProducts = useCallback(async (): Promise<boolean> => {
    const st = syncStateRef.current;
    if (st.running) {
      st.again = true; // run once more when the current sync finishes
      return true;
    }
    st.running = true;
    try {
      const result = await getPosCatalog(sinceRef.current || undefined);
      if (!result.success || !result.data) return false;
      const data = result.data as {
        full: boolean;
        products?: RawPosProduct[];
        changed?: RawPosProduct[];
        removed?: string[];
        serverTime: string;
      };

      let changed = false;
      if (data.full) {
        productMapRef.current = new Map((data.products || []).map((p) => [p._id, p]));
        changed = true;
      } else {
        const map = productMapRef.current;
        for (const p of data.changed || []) {
          map.set(p._id, p);
          changed = true;
        }
        for (const id of data.removed || []) {
          if (map.delete(id)) changed = true;
        }
      }
      sinceRef.current = data.serverTime;

      if (changed) {
        showProducts();
        saveCatalog(data.serverTime, [...productMapRef.current.values()]);
      }
      return true;
    } catch {
      return false;
    } finally {
      st.running = false;
      if (st.again) {
        st.again = false;
        syncProducts();
      }
    }
  }, [showProducts]);

  // First load: cache first (instant), then sync with the backend
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = await loadCatalog();
      if (cancelled) return;
      if (cached && cached.products.length > 0) {
        productMapRef.current = new Map(cached.products.map((p) => [p._id, p]));
        sinceRef.current = cached.since;
        showProducts();
        setIsLoadingProducts(false); // usable right away
      }

      const ok = await syncProducts();
      if (cancelled) return;
      if (!ok && !cached) {
        toast.error("Failed to load products");
        setProducts([]);
      }
      setIsLoadingProducts(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [showProducts, syncProducts]);

  // Live updates: socket signal, tab becoming visible, and a 60s fallback
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const resync = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        syncProducts();
      }, 200);
    };

    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    const socket = apiUrl ? io(apiUrl, { transports: ["websocket", "polling"] }) : null;
    let connectedBefore = false;
    socket?.on("products:changed", resync);
    socket?.on("connect", () => {
      if (connectedBefore) resync(); // catch up on changes missed while disconnected
      connectedBefore = true;
    });

    const onVisible = () => {
      if (document.visibilityState === "visible") resync();
    };
    document.addEventListener("visibilitychange", onVisible);
    const interval = setInterval(resync, 60_000);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      socket?.disconnect();
    };
  }, [syncProducts]);

  // Barcode scanner listener
  useEffect(() => {
    let scanBuffer = "";
    let scanTimeout: NodeJS.Timeout;

    const handleKeyPress = (e: KeyboardEvent) => {
      // Only skip if the barcode input field itself is focused
      // This allows barcode scanner to work even when search or customer fields are focused
      if (document.activeElement === barcodeInputRef.current) {
        return;
      }

      clearTimeout(scanTimeout);

      if (e.key === "Enter" && scanBuffer.length > 5) {
        handleBarcodeScanned(scanBuffer);
        scanBuffer = "";
      } else {
        scanBuffer += e.key;
        scanTimeout = setTimeout(() => {
          scanBuffer = "";
        }, 100);
      }
    };

    window.addEventListener("keypress", handleKeyPress);
    return () => window.removeEventListener("keypress", handleKeyPress);
  }, [handleBarcodeScanned]);

  // Click outside suggestions
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        suggestionsRef.current &&
        !suggestionsRef.current.contains(event.target as Node) &&
        phoneInputRef.current &&
        !phoneInputRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    if (showSuggestions) {
      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showSuggestions]);

  // Keyboard shortcuts. On many laptops the F keys change sound and brightness, so
  // Alt + 2 / 3 / 8 does the same as F2 / F3 / F8. `code` is the key itself, whatever
  // keyboard language is on. No dependency list on purpose: F8 has to save exactly
  // what is on the screen (discount, customer, ...), not what was there earlier.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowInvoiceModal(false);
        setShowHeldOrdersModal(false);
        setShowHoldOrderModal(false);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      const pressed = (n: number) =>
        e.altKey ? e.code === `Digit${n}` : e.code === `F${n}` || e.key === `F${n}`;

      if (pressed(2) || pressed(3)) {
        e.preventDefault();
        if (showSourcedItemModal) return;
        setShowInvoiceModal(false); // the last sale is done: on to the next customer
        const box = pressed(2) ? searchInputRef.current : barcodeInputRef.current;
        box?.focus();
        box?.select();
      } else if (pressed(8)) {
        e.preventDefault();
        // One press is one sale, also when the key is held down or pressed again
        if (e.repeat || isProcessing || showInvoiceModal || showSourcedItemModal) return;
        if (cart.length === 0) {
          toast.error("Cart is empty!", { id: "pos-cart-empty" });
        } else {
          processPayment();
        }
      } else if (pressed(9) && cart.length > 0) {
        e.preventDefault();
        setShowHoldOrderModal(true);
      } else if (pressed(10)) {
        e.preventDefault();
        setShowHeldOrdersModal(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  // ==================== HANDLERS ====================

  const searchCustomers = useCallback(async (phone: string): Promise<Customer[]> => {
    if (!phone || phone.length < 3) {
      setCustomerSuggestions([]);
      setShowSuggestions(false);
      return [];
    }

    setIsSearchingCustomer(true);
    try {
      // Search by phone number specifically
      const result = await getAllCustomers({ search: phone, limit: 10 });
      if (result.success && result.data?.customers?.length > 0) {
        const customers = result.data!.customers;
        setCustomerSuggestions(customers);
        setShowSuggestions(true);
        return customers;
      } else {
        setCustomerSuggestions([]);
        setShowSuggestions(false);
        return [];
      }
    } catch {
      setCustomerSuggestions([]);
      setShowSuggestions(false);
      return [];
    } finally {
      setIsSearchingCustomer(false);
    }
  }, []);

  const handlePhoneInput = (value: string) => {
    const phone = value.replace(/\D/g, "");
    setCustomerPhone(phone);

    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);

    if (!phone) {
      setSelectedCustomer(null);
      setCustomerName("");
      setCustomerEmail("");
      setCustomerSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    if (phone.length >= 3) {
      searchDebounceRef.current = setTimeout(() => {
        searchCustomers(phone);
      }, 400);
    }
  };

  const selectCustomer = (customer: Partial<Customer> & { _id?: string }) => {
    setSelectedCustomer({
      id: customer._id || customer.id || "",
      _id: customer._id,
      name: customer.name || "",
      phone: customer.phone || "",
      email: customer.email,
      membershipType: customer.membershipType || "regular",
      loyaltyPoints: customer.loyaltyPoints || 0,
      totalSpent: customer.totalSpent || 0,
    });
    setCustomerPhone(customer.phone || "");
    setCustomerName(customer.name || "");
    setCustomerEmail(customer.email || "");
    setShowSuggestions(false);
    toast.success(`Selected: ${customer.name}`);
  };

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      toast.error("Out of stock!");
      return;
    }

    const existingItem = cart.find((item) => item.id === product.id);

    if (existingItem) {
      if (existingItem.quantity >= product.stock) {
        toast.error("Insufficient stock!");
        return;
      }
      setCart(
        cart.map((item) =>
          item.id === product.id
            ? {
                ...item,
                quantity: item.quantity + 1,
                subtotal: (item.quantity + 1) * item.price,
              }
            : item
        )
      );
    } else {
      setCart([
        ...cart,
        { ...product, quantity: 1, subtotal: product.price, discount: 0 },
      ]);
    }
  };

  const updateQuantity = (id: string, delta: number) => {
    setCart(
      cart
        .map((item) => {
          if (item.id === id) {
            const newQuantity = item.quantity + delta;
            if (newQuantity <= 0) return null;
            if (newQuantity > item.stock) {
              toast.error("Insufficient stock!");
              return item;
            }
            return {
              ...item,
              quantity: newQuantity,
              subtotal: newQuantity * item.price,
            };
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const removeFromCart = (id: string) => {
    setCart(cart.filter((item) => item.id !== id));
    const newDiscount = { ...itemDiscount };
    delete newDiscount[id];
    setItemDiscount(newDiscount);
  };

  const clearCart = () => {
    setCart([]);
    setItemDiscount({});
    setAppliedDiscount(0);
    setExtraCharge(0);
    toast.success("Cart cleared");
  };

  // Calculations
  const getItemDiscount = (item: CartItem) => {
    const discountPercent = itemDiscount[item.id] || 0;
    return (item.subtotal * discountPercent) / 100;
  };

  const getItemFinalPrice = (item: CartItem) => {
    return item.subtotal - getItemDiscount(item);
  };

  const calculateSubtotal = () =>
    cart.reduce((sum, item) => sum + item.subtotal, 0);

  const calculateItemDiscounts = () =>
    cart.reduce((sum, item) => sum + getItemDiscount(item), 0);

  const getMembershipDiscount = () => {
    if (
      !selectedCustomer?.membershipType ||
      selectedCustomer.membershipType === "none" ||
      selectedCustomer.membershipType === "regular"
    )
      return 0;
    const subtotal = calculateSubtotal() - calculateItemDiscounts();
    const rates: Record<string, number> = {
      silver: 0.05,
      gold: 0.1,
      platinum: 0.15,
    };
    return subtotal * (rates[selectedCustomer.membershipType] || 0);
  };

  const calculateOrderDiscount = () => {
    const subtotal =
      calculateSubtotal() - calculateItemDiscounts() - getMembershipDiscount();
    if (discountType === "percent") {
      return (subtotal * appliedDiscount) / 100;
    }
    return Math.min(appliedDiscount, subtotal);
  };

  const calculateGrandTotal = () => {
    return (
      calculateSubtotal() -
      calculateItemDiscounts() -
      getMembershipDiscount() -
      calculateOrderDiscount()
    );
  };

  // Full change before any extra is kept
  const getRawChangeAmount = () => {
    const received = parseFloat(receivedAmount) || 0;
    return Math.max(0, received - calculateGrandTotal());
  };

  // Extra kept from the change: cash only, never more than the change itself
  const getExtraCharge = () => {
    if (paymentMethod !== "cash") return 0;
    const extra = Math.min(Math.max(0, extraCharge), getRawChangeAmount());
    return Math.round(extra * 100) / 100;
  };

  const getChangeAmount = () => getRawChangeAmount() - getExtraCharge();

  // Removed closePaymentModal - no longer needed

  // createCustomer reads one JSON field, "customerData".
  const newCustomerForm = () => {
    const form = new FormData();
    form.append(
      "customerData",
      JSON.stringify({
        name: customerName.trim() || "Walk-in Customer",
        phone: customerPhone.trim(),
        email: customerEmail.trim() || undefined,
      })
    );
    return form;
  };

  const processPayment = async () => {
    const grandTotal = calculateGrandTotal();
    const extra = getExtraCharge();

    if (paymentMethod === "cash") {
      const received = parseFloat(receivedAmount) || 0;
      // Accept payment if received amount covers at least the floor of grand total
      // e.g., if total is 19.80, accepting 19 is valid
      if (received < Math.floor(grandTotal)) {
        toast.error("Insufficient amount!");
        cashInputRef.current?.focus();
        cashInputRef.current?.select();
        return;
      }
    }

    setIsProcessing(true);
    try {
      // Handle customer
      let customerId = selectedCustomer?._id || selectedCustomer?.id;
      let customerData = selectedCustomer;

      // Auto-create customer if phone exists but no customer selected. Only for a
      // whole number: a part of it would put the sale under some other customer.
      if (!customerId && customerPhone.replace(/\D/g, "").length >= 11) {
        try {
          // Check if customer already exists by phone
          const checkResult = await getAllCustomers({ search: customerPhone.trim(), limit: 1 });
          if (checkResult.success && checkResult.data?.customers?.length > 0) {
            // Customer exists, use it
            const existingCustomer = checkResult.data!.customers[0];
            customerId = existingCustomer._id;
            customerData = {
              id: existingCustomer._id,
              _id: existingCustomer._id,
              name: existingCustomer.name || customerName.trim() || "Walk-in Customer",
              phone: existingCustomer.phone || customerPhone.trim(),
              email: existingCustomer.email || customerEmail.trim() || undefined,
              membershipType: existingCustomer.membershipType || "regular",
              loyaltyPoints: existingCustomer.loyaltyPoints || 0,
              totalSpent: existingCustomer.totalSpent || 0,
            };
          } else {
            // Create new customer with phone (name and email optional)
            const createResult = await createCustomer(newCustomerForm());
            if (createResult.success && createResult.data) {
              customerId = createResult.data._id;
              customerData = {
                id: createResult.data._id,
                _id: createResult.data._id,
                name: createResult.data.name || customerName.trim() || "Walk-in Customer",
                phone: createResult.data.phone || customerPhone.trim(),
                email: createResult.data.email || customerEmail.trim() || undefined,
                membershipType: createResult.data.membershipType || "regular",
                loyaltyPoints: createResult.data.loyaltyPoints || 0,
                totalSpent: createResult.data.totalSpent || 0,
              };
              toast.success("New customer created");
            } else {
              toast.error("Customer was not saved: " + (createResult.error || "unknown error"));
            }
          }
        } catch (error) {
          console.error("Error handling customer:", error);
          // Continue with sale even if customer creation fails
        }
      }

      if (!storeId) {
        toast.error("Store not configured!");
        return;
      }

      // Create sale using server action
      const saleData = {
        storeId,
        customerId: customerId || undefined,
        items: cart.map((item) => ({
          productId: item.id,
          quantity: item.quantity,
          discount: getItemDiscount(item),
          isSourced: item.isSourced,
          sourcingCost: item.sourcingCost,
        })),
        payments: [
          {
            method: paymentMethod,
            amount: grandTotal + extra,
            reference:
              paymentMethod !== "cash" ? `REF-${Date.now()}` : undefined,
          },
        ],
        extraCharge: extra,
        // Membership + cart-level discount, so the saved total matches what was charged
        orderDiscount: getMembershipDiscount() + calculateOrderDiscount(),
      };

      const formData = new FormData();
      formData.append("saleData", JSON.stringify(saleData));

      console.log("Creating sale with data:", saleData);
      const saleResult = await createSale(formData);
      console.log("Sale result:", saleResult);

      if (!saleResult.success || !saleResult.data) {
        const errorMsg = saleResult.error || "Failed to create sale";
        console.error("Sale creation failed:", errorMsg, saleResult);
        throw new Error(errorMsg);
      }

      const savedSale = saleResult.data;
      syncProducts(); // stock changed: pull the updated products
      console.log("Sale created successfully:", savedSale);

      // Create invoice
      const invoice: Invoice = {
        invoiceNumber: savedSale.saleNo,
        date: savedSale.createdAt || new Date().toISOString(),
        customer: customerData || {
          name: customerName.trim() || "Walk-in Customer",
          phone: customerPhone.trim() || "",
        },
        items: cart.map((item) => ({
          id: item.id,
          name: item.name,
          sku: item.sku,
          quantity: item.quantity,
          price: item.price,
          unit: item.unit,
          discount: getItemDiscount(item),
          finalPrice: getItemFinalPrice(item),
        })),
        subtotal: calculateSubtotal(),
        itemDiscounts: calculateItemDiscounts(),
        membershipDiscount: getMembershipDiscount(),
        orderDiscount: calculateOrderDiscount(),
        grandTotal,
        paymentMethod,
        receivedAmount:
          paymentMethod === "cash" ? parseFloat(receivedAmount) : grandTotal,
        changeAmount: paymentMethod === "cash" ? getChangeAmount() : 0,
        extraCharge: extra,
      };

      setLastInvoice(invoice);
      setCart([]);
      setItemDiscount({});
      setAppliedDiscount(0);
      setSelectedCustomer(null);
      setReceivedAmount("");
      setExtraCharge(0);
      setCustomerPhone("");
      setCustomerName("");
      setCustomerEmail("");
      
      // Conditionally show invoice modal or just toast
      if (showInvoiceAfterSale) {
        setShowInvoiceModal(true);
      } else {
        toast.success("Sale completed! Ready for new sale.");
      }
    } catch (error: any) {
      console.error("Payment process error:", error);
      const errorMessage = error.message || error.response?.data?.message || "Payment failed!";
      toast.error(errorMessage);
    } finally {
      setIsProcessing(false);
    }
  };

  const processDueSale = async () => {
    if (cart.length === 0) {
      toast.error("Cart is empty!");
      return;
    }

    // Without a customer nobody knows later who has to pay. The whole number:
    // a part of it would match some other customer.
    if (!selectedCustomer && customerPhone.replace(/\D/g, "").length < 11) {
      toast.error("Due sale: enter the customer's full mobile number");
      // The box is folded away until the customer part is open.
      setShowCustomerInput(true);
      setTimeout(() => phoneInputRef.current?.focus(), 0);
      return;
    }

    setIsProcessing(true);
    try {
      // Handle customer
      let customerId = selectedCustomer?._id || selectedCustomer?.id;
      let customerData = selectedCustomer;

      if (!customerId && customerPhone.trim()) {
        try {
          const checkResult = await getAllCustomers({ search: customerPhone.trim(), limit: 1 });
          if (checkResult.success && checkResult.data?.customers?.length > 0) {
            const existingCustomer = checkResult.data!.customers[0];
            customerId = existingCustomer._id;
            customerData = {
              id: existingCustomer._id,
              _id: existingCustomer._id,
              name: existingCustomer.name || customerName.trim() || "Walk-in Customer",
              phone: existingCustomer.phone || customerPhone.trim(),
              email: existingCustomer.email || customerEmail.trim() || undefined,
              membershipType: existingCustomer.membershipType || "regular",
              loyaltyPoints: existingCustomer.loyaltyPoints || 0,
              totalSpent: existingCustomer.totalSpent || 0,
            };
          } else {
            const createResult = await createCustomer(newCustomerForm());
            if (createResult.success && createResult.data) {
              customerId = createResult.data._id;
              customerData = {
                id: createResult.data._id,
                _id: createResult.data._id,
                name: createResult.data.name || customerName.trim() || "Walk-in Customer",
                phone: createResult.data.phone || customerPhone.trim(),
                email: createResult.data.email || customerEmail.trim() || undefined,
                membershipType: createResult.data.membershipType || "regular",
                loyaltyPoints: createResult.data.loyaltyPoints || 0,
                totalSpent: createResult.data.totalSpent || 0,
              };
              toast.success("New customer created");
            } else {
              toast.error("Customer was not saved: " + (createResult.error || "unknown error"));
              return;
            }
          }
        } catch (error) {
          console.error("Error handling customer:", error);
        }
      }

      if (!storeId) {
        toast.error("Store not configured!");
        return;
      }

      const grandTotal = calculateGrandTotal();

      const saleData = {
        storeId,
        customerId: customerId || undefined,
        isDue: true,
        items: cart.map((item) => ({
          productId: item.id,
          quantity: item.quantity,
          discount: getItemDiscount(item),
          isSourced: item.isSourced,
          sourcingCost: item.sourcingCost,
        })),
        payments: [{ method: "due", amount: 0 }],
        // Membership + cart-level discount, so the saved due matches the bill
        orderDiscount: getMembershipDiscount() + calculateOrderDiscount(),
      };

      const formData = new FormData();
      formData.append("saleData", JSON.stringify(saleData));

      const saleResult = await createSale(formData);

      if (!saleResult.success || !saleResult.data) {
        throw new Error(saleResult.error || "Failed to create due sale");
      }

      const savedSale = saleResult.data;
      syncProducts(); // stock changed: pull the updated products

      const invoice: Invoice = {
        invoiceNumber: savedSale.saleNo,
        date: savedSale.createdAt || new Date().toISOString(),
        customer: customerData || {
          name: customerName.trim() || "Walk-in Customer",
          phone: customerPhone.trim() || "",
        },
        items: cart.map((item) => ({
          id: item.id,
          name: item.name,
          sku: item.sku,
          quantity: item.quantity,
          price: item.price,
          unit: item.unit,
          discount: getItemDiscount(item),
          finalPrice: getItemFinalPrice(item),
        })),
        subtotal: calculateSubtotal(),
        itemDiscounts: calculateItemDiscounts(),
        membershipDiscount: getMembershipDiscount(),
        orderDiscount: calculateOrderDiscount(),
        grandTotal,
        paymentMethod: "due",
        receivedAmount: 0,
        changeAmount: 0,
        isDue: true,
        dueAmount: grandTotal,
      };

      setLastInvoice(invoice);
      setCart([]);
      setItemDiscount({});
      setAppliedDiscount(0);
      setSelectedCustomer(null);
      setReceivedAmount("");
      setCustomerPhone("");
      setCustomerName("");
      setCustomerEmail("");

      toast.success("Due sale recorded successfully!", { icon: "📋" });

      if (showInvoiceAfterSale) {
        setShowInvoiceModal(true);
      }
    } catch (error: any) {
      console.error("Due sale error:", error);
      toast.error(error.message || "Failed to record due sale!");
    } finally {
      setIsProcessing(false);
    }
  };

  const startNewSale = () => {
    setShowInvoiceModal(false);
    setLastInvoice(null);
    // Fully refresh POS state (products, cart, customer, etc.)
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  const handleSourcedItemConfirm = (items: { product: Product; qty: number; cost: number; price: number }[]) => {
    setCart((prevCart) => {
      const newCart = [...prevCart];
      
      items.forEach(({ product, qty, cost, price }) => {
        // Check if item exists in cart (must match both ID and be sourced)
        const existingIndex = newCart.findIndex(
          (item) => item.id === product.id && item.isSourced
        );

        if (existingIndex >= 0) {
          // Update existing sourced item
          newCart[existingIndex].quantity += qty;
          newCart[existingIndex].subtotal = newCart[existingIndex].quantity * price;
        } else {
          // Add new sourced item
          newCart.push({
            ...product,
            quantity: qty,
            price: price, // Use custom sale price
            cost: cost || product.cost, // Record source cost
            subtotal: price * qty,
            discount: 0,
            isSourced: true,
            sourcingCost: cost,
            // Override stock to avoid validation errors in UI
            stock: 999999,
          });
        }
      });
      
      return newCart;
    });
    toast.success(`${items.length} Sourced Items Added`);
  };

  const quickCashAmounts = [50, 100, 200, 500, 1000];

  const filteredProducts = products.filter((product) => {
    const matchesSearch =
      !searchQuery ||
      product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.sku?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.barcode?.includes(searchQuery) ||
      product.genericName?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory =
      selectedCategory === "all" || product.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  return (
    <div
      className={`h-[calc(100vh-5rem)] flex font-sans transition-colors duration-300 ${
        isDarkMode ? "bg-gray-950 text-gray-100" : "bg-slate-50 text-gray-800"
      }`}
    >
      {/* Left Panel - Products with Header */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <POSHeader
          isDarkMode={isDarkMode}
          storeName={storeName}
          heldOrdersCount={heldOrders.length}
          onOpenHeldOrders={() => setShowHeldOrdersModal(true)}
        />

        <POSProducts
          isDarkMode={isDarkMode}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          barcodeInput={barcodeInput}
          setBarcodeInput={setBarcodeInput}
          handleBarcodeScanned={handleBarcodeScanned}
          scannerActive={scannerActive}
          setScannerActive={setScannerActive}
          searchInputRef={searchInputRef}
          barcodeInputRef={barcodeInputRef}
          categories={categories}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          isLoadingProducts={isLoadingProducts}
          filteredProducts={filteredProducts}
          addToCart={addToCart}
        />
      </div>

      {/* Right Panel - Cart (Full Height) */}
      <POSCart
          isDarkMode={isDarkMode}
          cart={cart}
          itemDiscount={itemDiscount}
          setItemDiscount={setItemDiscount}
          clearCart={clearCart}
          updateQuantity={updateQuantity}
          removeFromCart={removeFromCart}
          getItemFinalPrice={getItemFinalPrice}
          calculateSubtotal={calculateSubtotal}
          calculateItemDiscounts={calculateItemDiscounts}
          getMembershipDiscount={getMembershipDiscount}
          calculateOrderDiscount={calculateOrderDiscount}
          calculateGrandTotal={calculateGrandTotal}
          selectedCustomer={selectedCustomer}
          setSelectedCustomer={setSelectedCustomer}
          customerPhone={customerPhone}
          handlePhoneInput={handlePhoneInput}
          customerName={customerName}
          setCustomerName={setCustomerName}
          customerEmail={customerEmail}
          setCustomerEmail={setCustomerEmail}
          isSearchingCustomer={isSearchingCustomer}
          showSuggestions={showSuggestions}
          customerSuggestions={customerSuggestions}
          selectCustomer={selectCustomer}
          paymentMethod={paymentMethod}
          setPaymentMethod={setPaymentMethod}
          receivedAmount={receivedAmount}
          setReceivedAmount={setReceivedAmount}
          getChangeAmount={getChangeAmount}
          getRawChangeAmount={getRawChangeAmount}
          extraCharge={getExtraCharge()}
          setExtraCharge={setExtraCharge}
          processPayment={processPayment}
          phoneInputRef={phoneInputRef}
          cashInputRef={cashInputRef}
          showCustomerInput={showCustomerInput}
          setShowCustomerInput={setShowCustomerInput}
          appliedDiscount={appliedDiscount}
          setAppliedDiscount={setAppliedDiscount}
          discountType={discountType}
          setDiscountType={setDiscountType}
          isProcessing={isProcessing}
          showInvoiceAfterSale={showInvoiceAfterSale}
          setShowInvoiceAfterSale={setShowInvoiceAfterSale}
          showCashChangeOnInvoice={showCashChangeOnInvoice}
          onToggleCashChangeOnInvoice={() =>
            setShowCashChangeOnInvoice((prev) => {
              const next = !prev;
              localStorage.setItem("showCashChangeOnInvoice", String(next));
              return next;
            })
          }
          onOpenSourcedModal={() => setShowSourcedItemModal(true)}
          processDueSale={processDueSale}
        />

      {/* PaymentModal removed - payment is now inline in POSCart */}

      <InvoiceModal
        showInvoiceModal={showInvoiceModal}
        lastInvoice={lastInvoice}
        storeName={storeName}
        shop={shop}
        startNewSale={startNewSale}
        showCashChangeOnInvoice={showCashChangeOnInvoice}
      />

      <SourcedItemModal
        isOpen={showSourcedItemModal}
        onClose={() => setShowSourcedItemModal(false)}
        products={products}
        onConfirm={handleSourcedItemConfirm}
        isDarkMode={isDarkMode}
      />

      {/* Global Styles for Scrollbar */}
      <style jsx global>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background-color: rgba(156, 163, 175, 0.5);
          border-radius: 20px;
        }
      `}</style>
    </div>
  );
};

export default PointOFSaleDetilasPage;