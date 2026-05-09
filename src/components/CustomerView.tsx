import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { ShoppingCart, Bell, Search, Plus, Minus, X, Check, Clock, RefreshCcw, Printer, FileText, ChevronRight } from 'lucide-react';
import { Button, Card, Badge } from './ui/Common';
import { MenuItem, Order, OrderItem, Category, Table } from '../types';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot, doc, updateDoc, addDoc, serverTimestamp, where, orderBy, getDocs, runTransaction } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestoreUtils';

export function CustomerView() {
  const { tableId } = useParams();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [table, setTable] = useState<Table | null>(null);
  const [cart, setCart] = useState<{ [key: string]: { qty: number, options: string[] } }>({});
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [activeOrders, setActiveOrders] = useState<Order[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [selectedOrderForReceipt, setSelectedOrderForReceipt] = useState<Order | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [paymentComplete, setPaymentComplete] = useState(false);
  const [transactionId, setTransactionId] = useState<string | null>(null);
  const [notificationSent, setNotificationSent] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [splashTimer, setSplashTimer] = useState(5);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);

  useEffect(() => {
    if (showSplash) {
      const interval = setInterval(() => {
        setSplashTimer(prev => {
          if (prev <= 1) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [showSplash]);

  useEffect(() => {
    // Categories
    const unsubCats = onSnapshot(query(collection(db, 'categories'), orderBy('index', 'asc')), (snap) => {
      const cats = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category));
      setCategories(cats);
      if (cats.length > 0 && !activeCategory) setActiveCategory(cats[0].id);
    });

    // Items
    const unsubItems = onSnapshot(collection(db, 'items'), (snap) => {
      setItems(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as MenuItem)));
    });

    // Find Table by number (tableId param might be number like '01')
    const qTables = query(collection(db, 'tables'), where('number', '==', tableId || ''));
    const unsubTable = onSnapshot(qTables, (snap) => {
      if (!snap.empty) {
        const tableDoc = snap.docs[0];
        const tableData = { id: tableDoc.id, ...tableDoc.data() } as Table;
        setTable(tableData);
        
        // Locked state check
        if (tableData.status === 'PAID_PENDING_CLEARING') {
          setPaymentComplete(true);
        }
      }
    });

    return () => {
      unsubCats();
      unsubItems();
      unsubTable();
    };
  }, [tableId]);

  useEffect(() => {
    if (!table) return;

    // Active & Past Orders for this table session
    const unsubOrders = onSnapshot(
      query(
        collection(db, 'orders'), 
        where('tableId', '==', table.id), 
        where('status', 'in', ['OPEN', 'PAID']),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setActiveOrders(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      }
    );

    return () => unsubOrders();
  }, [table]);

  const handleReorder = (order: Order) => {
    let reorderedCount = 0;
    order.items.forEach(orderItem => {
      const menuItem = items.find(i => i.id === orderItem.itemId);
      if (menuItem && menuItem.isAvailable && (menuItem.stock === undefined || menuItem.stock > 0)) {
        const qty = Math.min(orderItem.quantity, menuItem.stock ?? 999);
        if (qty > 0) {
          handleAddToCart(menuItem, orderItem.selectedOptions || [], qty);
          reorderedCount++;
        }
      }
    });

    if (reorderedCount > 0) {
      setIsHistoryOpen(false);
      setIsCartOpen(true);
    }
  };

  const handleReorderItem = (orderItem: OrderItem) => {
    const menuItem = items.find(i => i.id === orderItem.itemId);
    if (menuItem && menuItem.isAvailable && (menuItem.stock === undefined || menuItem.stock > 0)) {
      const qty = Math.min(orderItem.quantity, menuItem.stock ?? 999);
      if (qty > 0) {
        handleAddToCart(menuItem, orderItem.selectedOptions || [], qty);
        setIsHistoryOpen(false);
        setIsCartOpen(true);
      }
    }
  };

  const cartTotal = Object.entries(cart).reduce((total, [cartKey, data]) => {
    const itemId = cartKey.split(':')[0];
    const item = items.find(i => i.id === itemId);
    if (!item) return total;
    
    const cartData = data as { qty: number, options: string[] };
    let itemPrice = item.price;
    cartData.options.forEach(optId => {
      const option = item.options?.find(o => o.id === optId);
      if (option) itemPrice += option.price;
    });
    
    return total + itemPrice * cartData.qty;
  }, 0);

  const totalDues = activeOrders.reduce((acc, ord) => acc + ord.total, 0);
  const cartCount = Object.values(cart).reduce((acc: number, curr: any) => acc + curr.qty, 0) as number;
  const promoItem = items.find(i => i.isPromo) || items[0];

  const handleAddToCart = (item: MenuItem, options: string[] = [], qty: number = 1) => {
    // Sort options to ensure consistent key generation
    const sortedOptions = [...options].sort();
    const cartKey = sortedOptions.length > 0 
      ? `${item.id}:${sortedOptions.join(',')}`
      : item.id;

    setCart(prev => {
      const existing = (prev[cartKey] as any) || { qty: 0, options: [] };
      return { 
        ...prev, 
        [cartKey]: { 
          qty: existing.qty + qty, 
          options: sortedOptions
        } 
      };
    });
    setCustomizingItem(null);
    setShowSplash(false);
  };

  const removeFromCart = (cartKey: string) => {
    setCart(prev => {
      const newCart = { ...prev };
      const existing = newCart[cartKey] as any;
      if (existing.qty > 1) {
        newCart[cartKey] = { ...existing, qty: existing.qty - 1 };
      } else {
        delete newCart[cartKey];
      }
      return newCart;
    });
  };

  const handleOrder = async () => {
    if (!table) return;

    const orderItems: OrderItem[] = Object.entries(cart).map(([cartKey, data]) => {
      const itemId = cartKey.split(':')[0];
      const item = items.find(i => i.id === itemId)!;
      const cartData = data as { qty: number, options: string[] };
      return {
        itemId,
        name: item.name,
        quantity: cartData.qty,
        price: item.price,
        status: 'SENT',
        selectedOptions: cartData.options
      };
    });

    try {
      await runTransaction(db, async (transaction) => {
        // Create Order
        const orderRef = doc(collection(db, 'orders'));
        transaction.set(orderRef, {
          tableId: table.id,
          items: orderItems,
          total: cartTotal,
          status: 'OPEN',
          createdAt: serverTimestamp(),
          source: 'QR'
        });

        // Update Table
        const tableRef = doc(db, 'tables', table.id);
        transaction.update(tableRef, { status: 'OCCUPIED' });

        // Deplete Stock
        for (const cartKey of Object.keys(cart)) {
          const itemId = cartKey.split(':')[0];
          const qty = cart[cartKey].qty;
          const itemRef = doc(db, 'items', itemId);
          const itemSnap = await transaction.get(itemRef);
          if (itemSnap.exists()) {
            const currentStock = itemSnap.data().stock ?? 0;
            transaction.update(itemRef, { stock: Math.max(0, currentStock - qty) });
          }
        }
      });
      
      setIsCartOpen(false);
      setCart({});
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'orders_inventory_customer');
    }
  };

  const processPayment = async () => {
    if (!table) return;
    setIsPaying(true);
    try {
      // Update all open orders for this table to PAID
      const openOrders = activeOrders.filter(o => o.status === 'OPEN');
      for (const order of openOrders) {
        await updateDoc(doc(db, 'orders', order.id), { status: 'PAID', updatedAt: serverTimestamp() });
      }

      // Update table status to locked
      const txId = `TX-${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
      await updateDoc(doc(db, 'tables', table.id), { 
        status: 'PAID_PENDING_CLEARING',
        lastTransactionId: txId 
      });
      
      setTransactionId(txId);
      setPaymentComplete(true);
      setIsPaying(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'payment');
      setIsPaying(false);
    }
  };

  const requestHelp = async () => {
    if (!table) return;
    setNotificationSent(true);
    try {
      await addDoc(collection(db, 'notifications'), {
        type: 'HELP_REQUEST',
        tableId: table.id,
        tableName: `Table ${table.number}`,
        message: 'Customer requested assistance via QR',
        status: 'UNREAD',
        createdAt: serverTimestamp()
      });
      setTimeout(() => setNotificationSent(false), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications');
    }
  };

  return (
    <div className="max-w-md mx-auto bg-white min-h-screen relative flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-white/80 backdrop-blur-md border-bottom border-neutral-100 p-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 italic font-display">Table {tableId}</h2>
          <p className="text-[10px] uppercase font-black tracking-widest text-neutral-400">iZND POS & GROWTH</p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="icon" onClick={() => setIsHistoryOpen(true)} className="relative">
            <Clock className="w-5 h-5" />
            {activeOrders.length > 0 && <span className="absolute -top-1 -right-1 w-2 h-2 bg-indigo-600 rounded-full" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={requestHelp} className="relative">
            <Bell className="w-5 h-5" />
            {notificationSent && <span className="absolute top-0 right-0 w-2 h-2 bg-red-500 rounded-full animate-ping" />}
          </Button>
          <Button variant="outline" size="icon" className="relative" onClick={() => setIsCartOpen(true)}>
            <ShoppingCart className="w-5 h-5" />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-indigo-600 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                {cartCount}
              </span>
            )}
          </Button>
        </div>
      </header>

      {/* Categories */}
      <div className="flex overflow-x-auto p-4 gap-2 no-scrollbar bg-white/50 backdrop-blur-sm sticky top-[72px] z-10">
        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className={`whitespace-nowrap px-4 py-2 rounded-full text-sm font-medium transition-colors ${
              activeCategory === cat.id 
                ? 'bg-neutral-900 text-white' 
                : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Menu List */}
      <div className="flex-1 p-4 space-y-4 pb-24">
        {items.filter(item => item.categoryId === activeCategory).map(item => {
          const isOutOfStock = item.stock !== undefined && item.stock <= 0;
          return (
            <motion.div layout key={item.id}>
              <Card className={`flex p-3 gap-4 transition-opacity ${isOutOfStock ? 'opacity-60' : ''}`}>
                <div className="w-20 h-20 bg-neutral-100 rounded-lg overflow-hidden flex-shrink-0">
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-neutral-300">
                      <Search className="w-6 h-6" />
                    </div>
                  )}
                </div>
                <div className="flex-1 py-1">
                  <div className="flex justify-between items-start">
                    <div className="flex flex-col">
                      <h3 className="font-bold text-neutral-900">{item.name}</h3>
                      {item.isPromo && (
                        <span className="text-[8px] font-black text-orange-500 uppercase tracking-widest mt-0.5">Hottest Dish</span>
                      )}
                    </div>
                    {isOutOfStock && (
                      <Badge variant="neutral" className="text-[8px] uppercase tracking-tighter">Sold Out</Badge>
                    )}
                  </div>
                  <p className="text-xs text-neutral-500 line-clamp-2 mt-0.5 mb-2">{item.description}</p>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-600">${item.price.toFixed(2)}</span>
                      <div className="flex items-center gap-2">
                      <button 
                        disabled={isOutOfStock}
                        onClick={() => setCustomizingItem(item)} 
                        className={`w-7 h-7 flex items-center justify-center rounded-full transition-colors ${isOutOfStock ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed' : 'bg-indigo-600 text-white'}`}
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <AnimatePresence>
        {showSplash && promoItem && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-[#0A0A0A] p-6 flex flex-col items-center justify-center text-center overflow-hidden"
          >
            {/* Background elements for "Hottest" feel */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-20">
              <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-orange-600 blur-[120px] rounded-full animate-pulse" />
              <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-indigo-600 blur-[120px] rounded-full animate-pulse" style={{ animationDelay: '1s' }} />
            </div>

            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              className="w-full max-w-sm space-y-10 relative z-10"
            >
              <div className="space-y-4">
                <Badge variant="warning" className="px-4 py-1.5 text-[10px] font-black uppercase tracking-[0.3em] bg-orange-500 text-white border-none shadow-lg shadow-orange-500/20">
                  Today's Hottest Dish
                </Badge>
                <div className="relative aspect-[4/5] w-full rounded-[2.5rem] overflow-hidden shadow-2xl border-2 border-white/10 group">
                  {promoItem.imageUrl ? (
                    <img src={promoItem.imageUrl} alt="Promo" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-neutral-900 flex items-center justify-center text-orange-500 text-8xl font-black italic">
                      {promoItem.name.substring(0, 1)}
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
                  <div className="absolute bottom-8 left-8 right-8 text-left">
                    <h2 className="text-4xl font-black text-white italic tracking-tighter uppercase leading-none mb-2">{promoItem.name}</h2>
                    <div className="flex items-center gap-2 text-orange-400 font-black">
                      <span className="text-sm opacity-50">$</span>
                      <span className="text-2xl">{promoItem.price.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-neutral-400 text-sm leading-relaxed max-w-[280px] mx-auto font-medium">
                {promoItem.description || "Our chef's premium selection of the day. A bold combination of flavors you cannot miss."}
              </p>

              <div className="flex flex-col gap-4">
                <Button 
                  className="w-full py-5 bg-white hover:bg-neutral-100 text-black font-black uppercase tracking-widest text-lg rounded-2xl shadow-xl shadow-white/5 active:scale-95 transition-all"
                  onClick={() => setCustomizingItem(promoItem)}
                >
                  GET IT NOW
                </Button>
                
                <button 
                  onClick={() => setShowSplash(false)}
                  className={`text-[11px] font-black uppercase tracking-[0.2em] transition-all duration-500 ${
                    splashTimer > 0 ? 'text-neutral-700 pointer-events-none' : 'text-neutral-500 hover:text-white'
                  }`}
                >
                  {splashTimer > 0 ? `Skip in ${splashTimer}s` : 'Skip to Full Menu'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Item Customizer Modal */}
      <AnimatePresence>
        {customizingItem && (
          <ItemCustomizer 
            item={customizingItem} 
            onClose={() => {
              setCustomizingItem(null);
              setShowSplash(false);
            }} 
            onConfirm={(options, qty) => handleAddToCart(customizingItem, options, qty)}
          />
        )}
      </AnimatePresence>

      {/* Cart Modal */}
      <AnimatePresence>
        {isCartOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setIsCartOpen(false)}
              className="fixed inset-0 bg-black/40 z-30" 
            />
            <motion.div 
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white rounded-t-3xl z-40 p-6 flex flex-col max-h-[85vh]"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold">Your Order</h3>
                <button onClick={() => setIsCartOpen(false)}><X className="w-6 h-6" /></button>
              </div>
              
              <div className="flex-1 overflow-y-auto space-y-4 mb-6">
                {Object.entries(cart).map(([cartKey, data]) => {
                  const itemId = cartKey.split(':')[0];
                  const item = items.find(i => i.id === itemId);
                  const cartData = data as { qty: number, options: string[] };
                  let itemPrice = item?.price || 0;
                  
                  // Calculate options price for subtotal
                  cartData.options.forEach(optId => {
                    const opt = item?.options?.find(o => o.id === optId);
                    if (opt) itemPrice += opt.price;
                  });

                  return (
                    <div key={cartKey} className="group relative">
                      <div className="flex justify-between items-start">
                        <div className="flex gap-4">
                          <div className="font-bold text-indigo-600 pt-0.5">{cartData.qty}x</div>
                          <div className="flex-1">
                            <div className="font-bold text-neutral-900 group-hover:text-indigo-600 transition-colors">{item?.name}</div>
                            {cartData.options.length > 0 && (
                              <div className="mt-1 space-y-0.5">
                                {cartData.options.map(optId => {
                                  const opt = item?.options?.find(o => o.id === optId);
                                  return (
                                    <div key={optId} className="text-[10px] text-neutral-500 flex items-center gap-1.5 font-medium uppercase tracking-tight">
                                      <div className="w-1 h-1 rounded-full bg-neutral-300" />
                                      {opt?.name}
                                      {opt && opt.price > 0 && <span className="text-indigo-400"> (+${opt.price.toFixed(2)})</span>}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-neutral-900">${(itemPrice * cartData.qty).toFixed(2)}</div>
                          <button 
                            onClick={() => removeFromCart(cartKey)}
                            className="text-[10px] font-black text-red-500 uppercase tracking-widest mt-1 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {cartCount === 0 && (
                  <div className="text-center py-12">
                    <div className="w-16 h-16 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-4">
                      <ShoppingCart className="w-8 h-8 text-neutral-300" />
                    </div>
                    <p className="text-sm font-bold text-neutral-400 uppercase tracking-widest">Cart is empty</p>
                  </div>
                )}
              </div>

              <div className="space-y-4 border-t border-neutral-100 pt-6">
                <div className="flex justify-between items-center text-lg">
                  <span className="font-medium text-neutral-600">Total</span>
                  <span className="font-bold text-2xl">${cartTotal.toFixed(2)}</span>
                </div>
                <Button 
                  className="w-full py-4 text-lg" 
                  disabled={cartCount === 0}
                  onClick={handleOrder}
                >
                  Confirm Order
                </Button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Order Tracking Modal */}
      <AnimatePresence>
        {isHistoryOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsHistoryOpen(false)} className="fixed inset-0 bg-black/60 z-50 backdrop-blur-sm" />
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white rounded-t-[2.5rem] z-50 flex flex-col max-h-[90vh] overflow-hidden">
              <div className="p-8 pb-4 flex justify-between items-center bg-white sticky top-0 z-10 border-b border-neutral-50 shadow-sm">
                <div>
                  <h3 className="text-2xl font-black uppercase tracking-tight">Order Activity</h3>
                  <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mt-1">Live Updates for Table {tableId}</p>
                </div>
                <button onClick={() => setIsHistoryOpen(false)} className="p-2 bg-neutral-100 rounded-full hover:bg-neutral-200 transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-8 pt-6 space-y-10 no-scrollbar">
                {activeOrders.length === 0 ? (
                  <div className="text-center py-24 opacity-30 flex flex-col items-center gap-4">
                    <Clock className="w-12 h-12" />
                    <span className="uppercase font-black tracking-widest text-xs">No Recent Orders Found</span>
                  </div>
                ) : (
                  activeOrders.map((order, idx) => (
                    <div key={idx} className="group">
                      <div className="flex justify-between items-start mb-6">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                             <span className="font-black text-[10px] text-neutral-400 uppercase tracking-widest">ID: {order.id.slice(0, 8)}</span>
                             <Badge variant={order.status === 'PAID' ? 'success' : 'indigo'} className="text-[9px] px-2 py-0.5 uppercase tracking-widest rounded-md">
                               {order.status}
                             </Badge>
                          </div>
                          <p className="text-[10px] text-neutral-300 font-bold">
                            {order.createdAt ? new Date(order.createdAt.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {order.status === 'PAID' && (
                            <button 
                              onClick={() => setSelectedOrderForReceipt(order)}
                              className="flex items-center gap-1.5 text-[10px] font-black text-neutral-500 uppercase tracking-widest hover:text-indigo-600 transition-colors"
                            >
                              <FileText className="w-3 h-3" />
                              Receipt
                            </button>
                          )}
                          <button 
                            onClick={() => handleReorder(order)}
                            className="flex items-center gap-1.5 text-[10px] font-black text-indigo-600 uppercase tracking-widest bg-indigo-50 px-3 py-1.5 rounded-full hover:bg-indigo-100 transition-all active:scale-95"
                          >
                            <RefreshCcw className="w-2.5 h-2.5" />
                            Reorder
                          </button>
                        </div>
                      </div>

                      <div className="space-y-6 relative ml-2 pl-6 border-l-2 border-neutral-100">
                        {order.items.map((item, i) => (
                          <div key={i} className="relative">
                            {/* Dot on the timeline */}
                            <div className={`absolute -left-[31px] top-1.5 w-4 h-4 rounded-full border-2 border-white shadow-sm flex items-center justify-center transition-all duration-500 ${
                              item.status === 'SERVED' ? 'bg-emerald-500' : 
                              item.status === 'READY' ? 'bg-orange-500' :
                              item.status === 'PREPARING' ? 'bg-indigo-500' : 'bg-neutral-300'
                            }`}>
                              {item.status === 'SERVED' && <Check className="w-2.5 h-2.5 text-white stroke-[4]" />}
                            </div>

                            <div className="flex-1 group/item">
                              <div className="flex justify-between items-start">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-black text-sm text-neutral-900 tracking-tight">{item.quantity}x {item.name}</span>
                                    <button 
                                      onClick={() => handleReorderItem(item)}
                                      className="p-1 opacity-0 group-hover/item:opacity-100 transition-opacity hover:bg-indigo-50 rounded text-indigo-400"
                                    >
                                      <RefreshCcw className="w-3 h-3" />
                                    </button>
                                  </div>
                                  {item.selectedOptions && item.selectedOptions.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                      {item.selectedOptions.map((optId, idx) => (
                                        <span key={idx} className="text-[9px] font-bold text-neutral-400 bg-neutral-50 px-1.5 py-0.5 rounded uppercase tracking-tighter">
                                          {items.find(mi => mi.options?.some(o => o.id === optId))?.options?.find(o => o.id === optId)?.name}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                                <div className="text-right">
                                  <span className={`text-[10px] font-black uppercase tracking-widest ${
                                    item.status === 'SERVED' ? 'text-emerald-500' : 
                                    item.status === 'READY' ? 'text-orange-500' :
                                    item.status === 'PREPARING' ? 'text-indigo-600' : 'text-neutral-300'
                                  }`}>
                                    {item.status}
                                  </span>
                                  <p className="text-[10px] font-bold text-neutral-400">${(item.price * item.quantity).toFixed(2)}</p>
                                </div>
                              </div>
                              
                              {/* Progress bar */}
                              <div className="w-full h-1 bg-neutral-100 mt-3 rounded-full overflow-hidden">
                                <motion.div 
                                  initial={{ width: 0 }}
                                  animate={{ 
                                    width: item.status === 'SENT' ? '25%' : 
                                           item.status === 'PREPARING' ? '50%' : 
                                           item.status === 'READY' ? '75%' : '100%' 
                                  }}
                                  className={`h-full transition-all duration-1000 ${
                                    item.status === 'SERVED' ? 'bg-emerald-500' : 'bg-indigo-600'
                                  }`} 
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-8 pt-6 border-t border-neutral-100 bg-neutral-50/50">
                <div className="flex justify-between items-center mb-6">
                  <div>
                    <span className="text-[10px] font-black uppercase text-neutral-400 tracking-[0.2em] block mb-1">Session Total</span>
                    <span className="text-3xl font-black text-neutral-900">${totalDues.toFixed(2)}</span>
                  </div>
                  {totalDues > 0 && activeOrders.some(o => o.status === 'OPEN') && (
                    <Badge variant="indigo" className="animate-pulse px-3 py-1">UNPAID</Badge>
                  )}
                </div>
                <div className="flex gap-4">
                  <Button 
                    className="flex-1 py-5 text-xl font-black uppercase tracking-widest rounded-2xl bg-indigo-600 shadow-xl shadow-indigo-200" 
                    disabled={activeOrders.length === 0 || !activeOrders.some(o => o.status === 'OPEN')}
                    onClick={() => {
                        setIsHistoryOpen(false);
                        setIsPaying(true);
                    }}
                  >
                    Confirm & Pay
                  </Button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Receipt View Modal */}
      <AnimatePresence>
        {selectedOrderForReceipt && (
          <ReceiptModal 
            order={selectedOrderForReceipt} 
            items={items}
            onClose={() => setSelectedOrderForReceipt(null)} 
          />
        )}
      </AnimatePresence>

      {/* Payment Simulation Flow */}
      <AnimatePresence>
        {isPaying && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] bg-[#141414] p-8 flex flex-col justify-center text-white">
            <div className="text-center space-y-8 max-w-sm mx-auto w-full">
              <div className="italic font-display text-2xl tracking-tighter text-indigo-400 mb-12">iZND Checkout</div>
              <div className="space-y-4">
                <Button variant="outline" className="w-full bg-white text-black py-4 font-bold border-none" onClick={processPayment}>
                  Pay with Apple Pay
                </Button>
                <Button variant="outline" className="w-full bg-indigo-600 text-white py-4 font-bold border-none" onClick={processPayment}>
                  Credit Card
                </Button>
                <div className="grid grid-cols-1 gap-2 pt-4">
                  <div className="text-[10px] font-black uppercase text-neutral-500 tracking-[0.2em] mb-2">E-Wallets</div>
                  <Button variant="outline" className="w-full bg-emerald-600 text-white py-4 font-bold border-none flex items-center justify-center gap-2" onClick={processPayment}>
                    GrabPay
                  </Button>
                  <Button variant="outline" className="w-full bg-sky-500 text-white py-4 font-bold border-none flex items-center justify-center gap-2" onClick={processPayment}>
                    Touch 'n Go eWallet
                  </Button>
                  <Button variant="outline" className="w-full bg-red-600 text-white py-4 font-bold border-none flex items-center justify-center gap-2" onClick={processPayment}>
                    Boost
                  </Button>
                </div>
                <Button variant="ghost" className="w-full text-neutral-500" onClick={() => setIsPaying(false)}>Cancel</Button>
              </div>
              <p className="text-[10px] uppercase font-black tracking-widest opacity-30">Secure payment via iZND Gateway</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Locked / Payment Confirmation UI */}
      <AnimatePresence>
        {paymentComplete && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[110] bg-white flex flex-col items-center justify-center p-8 text-center">
            <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="w-24 h-24 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-8">
              <Check className="w-12 h-12" />
            </motion.div>
            <h2 className="text-4xl font-black tracking-tighter uppercase mb-4">Payment Success!</h2>
            <div className="mb-8 p-3 bg-neutral-50 rounded-xl border border-neutral-100">
              <p className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] mb-1">Transaction ID</p>
              <code className="font-mono font-bold text-neutral-900 bg-white px-3 py-1 rounded-lg border border-neutral-200">
                {transactionId || 'PROCESSING...'}
              </code>
            </div>
            <p className="text-neutral-500 max-w-xs mx-auto mb-12 leading-relaxed text-sm">
              Your payment of <span className="font-bold text-neutral-900">${totalDues.toFixed(2)}</span> has been confirmed. 
              <br/><br/>
              The table is now <span className="text-indigo-600 font-bold">LOCKED</span>. Please wait for our team to clear your table and prepare it for the next guest.
            </p>
            <div className="p-6 bg-indigo-50 border border-indigo-100 rounded-3xl w-full max-w-xs">
              <div className="flex items-center gap-3 text-indigo-700 font-bold mb-1">
                <Bell className="w-4 h-4 animate-bounce" /> Waiting for Staff
              </div>
              <p className="text-[10px] text-indigo-400 uppercase font-black tracking-widest">Est. Wait: 2-3 Minutes</p>
            </div>
            <button 
              onClick={() => navigate('/')}
              className="mt-12 text-xs font-black uppercase tracking-widest text-neutral-300 hover:text-neutral-900 transition-all"
            >
              Exit to Home
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Action Bar (View Cart) */}
      {!isCartOpen && cartCount > 0 && (
        <div className="fixed bottom-6 left-0 right-0 px-6 max-w-md mx-auto z-10">
          <motion.button
            initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
            onClick={() => setIsCartOpen(true)}
            className="w-full bg-indigo-600 text-white rounded-2xl p-4 shadow-xl flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="bg-white/20 px-2 py-0.5 rounded text-sm font-bold">{cartCount}</div>
              <span className="font-bold">View Order</span>
            </div>
            <span className="font-bold">${cartTotal.toFixed(2)}</span>
          </motion.button>
        </div>
      )}
    </div>
  );
}

function ReceiptModal({ order, items, onClose }: { order: Order, items: MenuItem[], onClose: () => void }) {
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 bg-black/80 backdrop-blur-md" />
      <motion.div 
        initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 20 }}
        className="w-full max-w-sm bg-white rounded-[2rem] overflow-hidden flex flex-col relative z-10 shadow-2xl"
      >
        <div className="p-8 pb-6 border-b border-dashed border-neutral-200 text-center space-y-4">
          <div className="w-16 h-16 bg-neutral-900 mx-auto rounded-2xl flex items-center justify-center text-white italic font-display text-2xl font-black mb-2">i</div>
          <h4 className="text-2xl font-black uppercase tracking-tighter">Official Receipt</h4>
          <div className="space-y-1">
            <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Transaction Verified</p>
            <p className="font-mono text-sm font-bold text-neutral-900">ID: {order.id.toUpperCase()}</p>
          </div>
        </div>

        <div className="p-8 flex-1 overflow-y-auto space-y-6 max-h-[50vh] no-scrollbar">
          <div className="space-y-4">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex justify-between items-start">
                <div className="flex gap-3">
                  <span className="text-xs font-black text-neutral-300">{item.quantity}x</span>
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-neutral-900 block">{item.name}</span>
                    {item.selectedOptions?.map(optId => {
                      const opt = items.find(mi => mi.options?.some(o => o.id === optId))?.options?.find(o => o.id === optId);
                      return <span key={optId} className="block text-[10px] text-neutral-400 font-medium">+ {opt?.name}</span>;
                    })}
                  </div>
                </div>
                <span className="text-xs font-black text-neutral-900">${(item.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
          </div>

          <div className="pt-6 border-t border-dashed border-neutral-200 space-y-3">
            <div className="flex justify-between text-[10px] font-black text-neutral-400 uppercase tracking-widest text-[10px]">
              <span>Subtotal</span>
              <span>${order.total.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-[10px] font-black text-neutral-400 uppercase tracking-widest">
              <span>Service Tax (6%)</span>
              <span>$0.00</span>
            </div>
            <div className="flex justify-between items-center pt-2">
              <span className="text-sm font-black uppercase tracking-widest text-neutral-900">Total Paid</span>
              <span className="text-2xl font-black text-indigo-600">${order.total.toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div className="p-8 bg-neutral-50 space-y-4">
          <div className="flex justify-between text-[8px] font-bold text-neutral-400 uppercase tracking-[0.2em]">
            <span>{order.createdAt ? new Date(order.createdAt.seconds * 1000).toLocaleString() : 'Just now'}</span>
            <span>TERMINAL #001</span>
          </div>
          <div className="flex gap-3">
            <Button className="flex-1 bg-white hover:bg-neutral-100 text-neutral-900 border-neutral-200 font-black uppercase tracking-widest text-xs py-4" variant="outline" onClick={handlePrint} icon={Printer}>
              Print
            </Button>
            <Button className="flex-1 py-4 font-black uppercase tracking-widest text-xs" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function ItemCustomizer({ item, onClose, onConfirm }: { item: MenuItem, onClose: () => void, onConfirm: (opts: string[], qty: number) => void }) {
  const [selectedOptions, setSelectedOptions] = useState<string[]>(
    item.options?.filter(o => o.isDefault).map(o => o.id) || []
  );
  const [quantity, setQuantity] = useState(1);

  // Group options by groupName
  const groupedOptions = (item.options || []).reduce((acc, opt) => {
    const groupName = opt.groupName || 'General';
    if (!acc[groupName]) acc[groupName] = [];
    acc[groupName].push(opt);
    return acc;
  }, {} as { [key: string]: typeof item.options });

  const toggleOption = (optId: string, groupName: string, isMulti: boolean) => {
    setSelectedOptions(prev => {
      if (isMulti) {
        return prev.includes(optId) ? prev.filter(id => id !== optId) : [...prev, optId];
      } else {
        // Single select: remove other options from the same group
        const groupOptionIds = groupedOptions[groupName]?.map(o => o.id) || [];
        const otherOptions = prev.filter(id => !groupOptionIds.includes(id));
        return [...otherOptions, optId];
      }
    });
  };

  const totalPrice = (item.price + selectedOptions.reduce((acc, optId) => {
    const opt = item.options?.find(o => o.id === optId);
    return acc + (opt?.price || 0);
  }, 0)) * quantity;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 backdrop-blur-sm px-4">
      <motion.div 
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
        className="w-full max-w-md bg-white rounded-t-[2.5rem] p-8 space-y-6 flex flex-col max-h-[92vh] shadow-2xl"
      >
        <div className="flex justify-between items-start">
          <div>
            <Badge variant="indigo" className="mb-2 uppercase tracking-widest px-3">Customize Order</Badge>
            <h3 className="text-3xl font-black tracking-tighter uppercase leading-none">{item.name}</h3>
          </div>
          <button onClick={onClose} className="p-3 bg-neutral-100 hover:bg-neutral-200 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-8 py-2 no-scrollbar">
          {item.imageUrl && (
            <div className="aspect-[16/10] w-full rounded-3xl overflow-hidden shadow-inner bg-neutral-100">
              <img src={item.imageUrl} className="w-full h-full object-cover" />
            </div>
          )}

          <div className="space-y-8 pb-10">
            {Object.entries(groupedOptions).map(([groupName, options]) => {
              const isMulti = options?.[0]?.isMultiSelect || false;
              return (
                <div key={groupName} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-400">{groupName}</h4>
                    <span className="text-[9px] font-bold text-neutral-300 uppercase bg-neutral-50 px-2 py-0.5 rounded">
                      {isMulti ? 'Multiple Choice' : 'Select One'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5">
                    {options?.map(opt => {
                      const isSelected = selectedOptions.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          onClick={() => toggleOption(opt.id, groupName, isMulti)}
                          className={`flex items-center justify-between p-4 rounded-2xl border-2 transition-all active:scale-[0.98] ${
                            isSelected 
                              ? 'border-indigo-600 bg-indigo-50/50 shadow-sm' 
                              : 'border-neutral-100 bg-white hover:border-neutral-200'
                          }`}
                        >
                          <div className="flex items-center gap-4">
                            <div className={`w-5 h-5 flex items-center justify-center border-2 transition-all ${
                              isSelected 
                                ? 'bg-indigo-600 border-indigo-600 shadow-sm' 
                                : 'bg-white border-neutral-200'
                            } ${isMulti ? 'rounded-lg' : 'rounded-full'}`}>
                              {isSelected && <Check className="w-3.5 h-3.5 text-white stroke-[4]" />}
                            </div>
                            <div className="text-left">
                              <span className={`font-bold block ${isSelected ? 'text-indigo-950' : 'text-neutral-700'}`}>
                                {opt.name}
                              </span>
                              {opt.isDefault && !isSelected && (
                                <span className="text-[8px] font-black text-neutral-400 uppercase tracking-widest">Recommended</span>
                              )}
                            </div>
                          </div>
                          {opt.price > 0 && (
                            <div className="flex flex-col items-end">
                              <span className={`text-xs font-black ${isSelected ? 'text-indigo-600' : 'text-neutral-400'}`}>
                                +${opt.price.toFixed(2)}
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {(!item.options || item.options.length === 0) && (
              <div className="text-center py-10 opacity-30 uppercase font-black tracking-widest text-[10px]">No customizations available</div>
            )}
          </div>

          <div className="space-y-4 pb-8">
            <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-400">Order Quantity</h4>
            <div className="flex items-center justify-between bg-neutral-50 p-3 rounded-[2rem] border border-neutral-100">
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="w-12 h-12 flex items-center justify-center bg-white rounded-2xl shadow-sm border border-neutral-200 hover:bg-neutral-50 active:scale-90 transition-all"
                >
                  <Minus className="w-5 h-5 text-neutral-600" />
                </button>
                <div className="w-12 text-center">
                  <span className="text-2xl font-black text-neutral-900">{quantity}</span>
                </div>
                <button 
                  onClick={() => {
                    const maxStock = item.stock ?? 999;
                    if (quantity < maxStock) {
                      setQuantity(quantity + 1);
                    }
                  }}
                  disabled={quantity >= (item.stock ?? 999)}
                  className="w-12 h-12 flex items-center justify-center bg-white rounded-2xl shadow-sm border border-neutral-200 hover:bg-neutral-50 active:scale-90 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <Plus className="w-5 h-5 text-neutral-600" />
                </button>
              </div>
              <div className="pr-4">
                 <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest block text-right">In Stock</span>
                 <span className="text-sm font-bold text-neutral-900 block text-right">{item.stock ?? '∞'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-neutral-100 flex items-center justify-between gap-4">
          <div className="flex flex-col">
            <span className="text-[10px] font-black opacity-40 uppercase">Total Price</span>
            <span className="text-2xl font-black text-neutral-900">${totalPrice.toFixed(2)}</span>
          </div>
          <Button 
            className="flex-1 py-5 text-lg bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase tracking-widest rounded-2xl"
            onClick={() => onConfirm(selectedOptions, quantity)}
          >
            Add to Order
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
