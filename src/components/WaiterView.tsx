import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Users, Bell, LogOut, ChevronRight, Plus, CheckCircle2, AlertCircle, Clock, Trash2, Edit2, Settings, X, ShoppingCart, Minus, Check } from 'lucide-react';
import { Button, Card, Badge } from './ui/Common';
import { Table, TableStatus, StaffNotification, Order, OrderItem, MenuItem, Category } from '../types';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot, doc, updateDoc, deleteDoc, addDoc, serverTimestamp, orderBy, where, setDoc, runTransaction } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { handleFirestoreError, OperationType } from '../lib/firestoreUtils';

export function WaiterView() {
  const { user, staffProfile } = useAuth();
  const [tables, setTables] = useState<Table[]>([]);
  const [notifications, setNotifications] = useState<StaffNotification[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [view, setView] = useState<'tables' | 'notifications' | 'admin'>('tables');
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  const [showTableModal, setShowTableModal] = useState(false);
  const [editingTable, setEditingTable] = useState<Table | null>(null);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [waiterCart, setWaiterCart] = useState<{ [key: string]: number }>({});

  useEffect(() => {
    if (!staffProfile) return;

    // Tables Listener
    const unsubTables = onSnapshot(collection(db, 'tables'), 
      (snap) => {
        const tableList = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Table));
        setTables(tableList);
        
        // Auto-seed if empty (as requested: "should already have at least a pre-set of 10 tables")
        if (snap.empty && staffProfile?.role === 'ADMIN') {
          // We don't call seedTenTables directly here because it uses addDoc multiple times 
          // and we want to avoid infinite loops if snapshots trigger rapidly.
          // But since snap.empty is true, it should be safe to run once.
          console.log("Seeding initial tables...");
          const initialTables = Array.from({ length: 10 }, (_, i) => ({
            number: (i + 1).toString().padStart(2, '0'),
            capacity: (i + 1) % 2 === 0 ? 4 : 2,
            status: 'AVAILABLE' as TableStatus
          }));
          
          const seed = async () => {
            try {
              for (const t of initialTables) {
                await addDoc(collection(db, 'tables'), t);
              }
            } catch (err) {
              console.error("Auto-seed failed:", err);
              // Not using handleFirestoreError here to avoid repetitive alerts during auto-seeding
            }
          };
          seed();
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'tables')
    );

    // Notifications Listener
    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), orderBy('createdAt', 'desc')),
      (snap) => {
        setNotifications(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as StaffNotification)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    // Categories Listener
    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), orderBy('index', 'asc')),
      (snap) => {
        setCategories(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'categories')
    );

    // Items Listener
    const unsubItems = onSnapshot(collection(db, 'items'), 
      (snap) => {
        setItems(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as MenuItem)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'items')
    );

    // Orders Listener
    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), where('status', '==', 'OPEN')),
      (snap) => {
        setOrders(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    return () => {
      unsubTables();
      unsubNotifs();
      unsubCats();
      unsubItems();
      unsubOrders();
    };
  }, [staffProfile]);

  const updateTableStatus = async (id: string, newStatus: TableStatus) => {
    try {
      await updateDoc(doc(db, 'tables', id), { status: newStatus });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tables/${id}`);
    }
  };

  const deleteTable = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'tables', id));
      if (selectedTable?.id === id) setSelectedTable(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tables/${id}`);
    }
  };

  const seedTenTables = async () => {
    try {
      const batch = [];
      for (let i = 1; i <= 10; i++) {
        const tableNum = i.toString().padStart(2, '0');
        // Check if table already exists by number to avoid duplicates if possible, 
        // but for simplicity we'll just add them if confirmed by user or if the list is empty.
        batch.push({
          number: tableNum,
          capacity: i % 2 === 0 ? 4 : 2,
          status: 'AVAILABLE' as TableStatus
        });
      }

      for (const t of batch) {
        await addDoc(collection(db, 'tables'), t);
      }
      alert('Successfully deployed 10 tables to the floor!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'tables_seed');
    }
  };

  const handleSaveTable = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const tableData = {
      number: formData.get('number') as string,
      capacity: parseInt(formData.get('capacity') as string),
      status: (formData.get('status') as TableStatus) || 'AVAILABLE',
    };

    try {
      if (editingTable) {
        await updateDoc(doc(db, 'tables', editingTable.id), tableData);
      } else {
        await addDoc(collection(db, 'tables'), tableData);
      }
      setShowTableModal(false);
      setEditingTable(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tables');
    }
  };

  const cancelOrderItem = async (orderId: string, itemIdx: number) => {
    if (!staffProfile || (staffProfile.role !== 'WAITER' && staffProfile.role !== 'CASHIER')) {
      alert("Only waiters or cashiers can void items.");
      return;
    }

    try {
      const orderRef = doc(db, 'orders', orderId);
      const order = orders.find(o => o.id === orderId);
      if (!order) return;
      const newItems = [...order.items];
      newItems[itemIdx] = { ...newItems[itemIdx], status: 'VOIDED' };
      await updateDoc(orderRef, { 
        items: newItems,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleWaiterOrder = async () => {
    if (!selectedTable) return;

    const orderItems: OrderItem[] = Object.entries(waiterCart).map(([itemId, qty]) => {
      const item = items.find(i => i.id === itemId)!;
      return {
        itemId,
        name: item.name,
        quantity: qty as number,
        price: item.price,
        status: 'SENT'
      };
    });

    const total = orderItems.reduce((acc, item) => acc + (item.price * item.quantity), 0);
    
    try {
      await runTransaction(db, async (transaction) => {
        // Create Order
        const orderRef = doc(collection(db, 'orders'));
        transaction.set(orderRef, {
          tableId: selectedTable.id,
          items: orderItems,
          total,
          status: 'OPEN',
          createdAt: serverTimestamp(),
          source: 'WAITER'
        });

        // Update Table
        const tableRef = doc(db, 'tables', selectedTable.id);
        transaction.update(tableRef, { status: 'OCCUPIED' });

        // Deplete Stock
        for (const cartItem of Object.entries(waiterCart)) {
          const [itemId, qty] = cartItem;
          const itemRef = doc(db, 'items', itemId);
          const itemSnap = await transaction.get(itemRef);
          if (itemSnap.exists()) {
            const currentStock = itemSnap.data().stock ?? 0;
            transaction.update(itemRef, { stock: Math.max(0, currentStock - (qty as number)) });
          }
        }
      });
      
      setWaiterCart({});
      setShowOrderModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'orders_inventory');
    }
  };

  const requestHelp = async () => {
    if (!selectedTable) return;
    try {
      const newNotif = {
        type: 'HELP_REQUEST',
        tableId: selectedTable.id,
        tableName: `Table ${selectedTable.number}`,
        message: `Assistance requested for Table ${selectedTable.number}`,
        status: 'UNREAD',
        createdAt: serverTimestamp()
      };
      await addDoc(collection(db, 'notifications'), newNotif);
      
      // Also mark the table as needing attention in state/Firestore
      await updateDoc(doc(db, 'tables', selectedTable.id), { 
        status: 'NEEDS_ATTENTION',
        lastAttentionRequest: serverTimestamp()
      });
      
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications');
    }
  };

  const getStatusColor = (status: TableStatus) => {
    switch (status) {
      case 'AVAILABLE': return 'bg-emerald-50 text-emerald-700 border-emerald-100';
      case 'OCCUPIED': return 'bg-blue-50 text-blue-700 border-blue-100';
      case 'WAITING_FOR_FOOD': return 'bg-amber-50 text-amber-700 border-amber-100';
      case 'PAID_PENDING_CLEARING': return 'bg-purple-50 text-purple-700 border-purple-100';
      case 'NEEDS_ATTENTION': return 'bg-red-50 text-red-700 border-red-100 animate-pulse';
      default: return 'bg-neutral-50 text-neutral-700 border-neutral-100';
    }
  };

  return (
    <div className="flex flex-col h-screen bg-neutral-50">
      {/* Header */}
      <header className="bg-white border-b border-neutral-200 px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center text-white font-bold">W</div>
          <div>
            <h1 className="font-bold text-neutral-900">Waiter #102</h1>
            <p className="text-xs text-neutral-500 font-medium uppercase tracking-wider">On Shift</p>
          </div>
        </div>
        <div className="flex bg-neutral-100 p-1 rounded-xl">
          <button 
            onClick={() => setView('tables')}
            className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${view === 'tables' ? 'bg-white shadow-sm text-indigo-600' : 'text-neutral-500'}`}
          >
            Floor
          </button>
          <button 
            onClick={() => setView('notifications')}
            className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all relative ${view === 'notifications' ? 'bg-white shadow-sm text-indigo-600' : 'text-neutral-500'}`}
          >
            Alerts
            {notifications.some(n => n.status === 'UNREAD') && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white" />
            )}
          </button>
          <button 
            onClick={() => setView('admin')}
            className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${view === 'admin' ? 'bg-white shadow-sm text-indigo-600' : 'text-neutral-500'}`}
          >
            Manage
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6">
        <AnimatePresence mode="wait">
          {view === 'tables' ? (
            <motion.div 
              key="tables"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4"
            >
              {tables.map(table => (
                <div 
                  key={table.id}
                  onClick={() => setSelectedTable(table)}
                  className="cursor-pointer active:scale-95 transition-transform"
                >
                  <Card 
                    className={`p-4 h-40 flex flex-col items-center justify-center text-center hover:border-indigo-400 hover:shadow-md transition-all ${getStatusColor(table.status)} border-2`}
                  >
                    <div className="text-[10px] font-black uppercase tracking-widest opacity-40">Table</div>
                    <div className="text-4xl font-black mb-1">{table.number}</div>
                    <div className="text-[10px] text-neutral-400 font-bold mb-3">Capacity: {table.capacity}</div>
                    <Badge variant={table.status === 'AVAILABLE' ? 'success' : 'neutral'} className="text-[9px] px-1.5">
                      {table.status.replace(/_/g, ' ')}
                    </Badge>
                  </Card>
                </div>
              ))}
            </motion.div>
          ) : view === 'notifications' ? (
            <motion.div 
              key="notifications"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
              className="max-w-2xl mx-auto space-y-3"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold">Recent Alerts</h2>
                <button className="text-sm text-indigo-600 font-bold" onClick={() => setNotifications([])}>Clear All</button>
              </div>
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-neutral-400">
                  <CheckCircle2 className="w-12 h-12 mb-4 opacity-20" />
                  <p>All clear for now!</p>
                </div>
              ) : (
                notifications.map(notif => (
                  <div key={notif.id}>
                    <Card className="p-4 flex items-start gap-4">
                      <div className={`p-3 rounded-xl ${notif.type === 'HELP_REQUEST' ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'}`}>
                        {notif.type === 'HELP_REQUEST' ? <AlertCircle className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-neutral-900">{notif.tableName}</span>
                          <span className="text-[10px] font-medium text-neutral-400">2 min ago</span>
                        </div>
                        <p className="text-sm text-neutral-600 mb-3">{notif.message}</p>
                        <div className="flex gap-2">
                          <Button variant="secondary" size="sm">Dismiss</Button>
                          <Button variant="primary" size="sm">Attend Now</Button>
                        </div>
                      </div>
                    </Card>
                  </div>
                ))
              )}
            </motion.div>
          ) : (
            <motion.div 
              key="admin"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
              className="max-w-4xl mx-auto space-y-6"
            >
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white p-6 rounded-3xl shadow-sm border border-neutral-100 gap-4">
                <div>
                  <h2 className="text-xl font-black uppercase tracking-tight">Table Management</h2>
                  <p className="text-sm text-neutral-500">Add, edit or remove tables from the floor</p>
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                  {tables.length === 0 && (
                    <Button onClick={seedTenTables} variant="outline" className="flex-1 sm:flex-none border-dashed border-2">Auto-Generate 10 Tables</Button>
                  )}
                  <Button onClick={() => setShowTableModal(true)} icon={Plus} className="flex-1 sm:flex-none">Add Table</Button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tables.map(table => (
                  <div key={table.id}>
                    <Card className="p-4 flex items-center justify-between group">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-neutral-100 rounded-xl flex items-center justify-center font-black text-xl">
                          {table.number}
                        </div>
                        <div>
                          <div className="font-bold text-neutral-900">Table {table.number}</div>
                          <div className="text-xs text-neutral-500 flex items-center gap-2">
                            <Users className="w-3 h-3" /> {table.capacity} Seats • {table.status}
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="ghost" size="icon" onClick={() => { setEditingTable(table); setShowTableModal(true); }}>
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-red-500 hover:bg-red-50" onClick={() => deleteTable(table.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </Card>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Table Management Modal */}
        <AnimatePresence>
          {showTableModal && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
              <motion.div 
                initial={{ opacity: 0 }} 
                animate={{ opacity: 1 }} 
                exit={{ opacity: 0 }}
                onClick={() => { setShowTableModal(false); setEditingTable(null); }}
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 20 }}
                className="relative w-full max-w-md"
              >
                <Card className="p-8 shadow-2xl border-indigo-100">
                  <div className="flex items-center justify-between mb-8">
                    <div>
                      <h2 className="text-2xl font-black uppercase tracking-tight text-neutral-900">
                        {editingTable ? 'Edit Table' : 'Add New Table'}
                      </h2>
                      <p className="text-[10px] font-black text-indigo-500 uppercase tracking-widest">
                        Floor Configuration
                      </p>
                    </div>
                    <button 
                      onClick={() => { setShowTableModal(false); setEditingTable(null); }}
                      className="p-2 hover:bg-neutral-100 rounded-full text-neutral-400 transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <form onSubmit={handleSaveTable} className="space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-neutral-400 tracking-wider px-1">Table identifier</label>
                        <input 
                          name="number" 
                          required 
                          placeholder="e.g. 12"
                          defaultValue={editingTable?.number} 
                          className="w-full px-4 py-3 rounded-2xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-neutral-50 font-bold text-lg" 
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-neutral-400 tracking-wider px-1">Seating Capacity</label>
                        <input 
                          name="capacity" 
                          type="number" 
                          required 
                          min="1"
                          max="20"
                          placeholder="4"
                          defaultValue={editingTable?.capacity} 
                          className="w-full px-4 py-3 rounded-2xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-neutral-50 font-bold text-lg" 
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-neutral-400 tracking-wider px-1">Initial Table Status</label>
                      <select 
                        name="status" 
                        defaultValue={editingTable?.status || 'AVAILABLE'} 
                        className="w-full px-4 py-3 rounded-2xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-neutral-50 font-bold"
                      >
                        <option value="AVAILABLE">Available for Guests</option>
                        <option value="OCCUPIED">Occupied (Internal)</option>
                        <option value="PAID_PENDING_CLEARING">Needs Clearing</option>
                        <option value="NEEDS_ATTENTION">Needs Attention</option>
                      </select>
                    </div>

                    <div className="flex gap-4 pt-4">
                      <Button 
                        type="button"
                        variant="secondary" 
                        className="flex-1 py-4 border-2 border-neutral-100" 
                        onClick={() => { setShowTableModal(false); setEditingTable(null); }}
                      >
                        Cancel
                      </Button>
                      <Button 
                        type="submit" 
                        className="flex-1 py-4 shadow-lg shadow-indigo-200"
                        icon={editingTable ? Edit2 : Plus}
                      >
                        {editingTable ? 'Update Table' : 'Deploy Table'}
                      </Button>
                    </div>
                  </form>
                </Card>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Selected Table Detail Drawer */}
        <AnimatePresence>
          {selectedTable && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedTable(null)} className="fixed inset-0 bg-black/40 z-40 backdrop-blur-sm" />
              <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} className="fixed top-0 right-0 h-full w-full max-w-md bg-white shadow-2xl z-50 flex flex-col">
                <div className="p-6 border-b border-neutral-100 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-indigo-600 text-white rounded-2xl flex items-center justify-center text-2xl font-black">
                      {selectedTable.number}
                    </div>
                    <div>
                      <h2 className="font-black uppercase tracking-tight">Table {selectedTable.number}</h2>
                      <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">{selectedTable.status}</p>
                    </div>
                  </div>
                  <button onClick={() => setSelectedTable(null)} className="p-2 hover:bg-neutral-100 rounded-full"><X className="w-6 h-6" /></button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-6 italic no-scrollbar">
                  {/* Table Actions */}
                  <div className="grid grid-cols-2 gap-3">
                    {selectedTable.status === 'AVAILABLE' ? (
                      <Button className="col-span-2 py-4" icon={Plus} onClick={() => setShowOrderModal(true)}>Open New Order</Button>
                    ) : (
                      <>
                        <Button variant="secondary" onClick={() => setShowOrderModal(true)} icon={Plus}>Add Items</Button>
                        <Button variant="outline" onClick={() => updateTableStatus(selectedTable.id, 'AVAILABLE')}>Quick Clear</Button>
                      </>
                    )}
                  </div>

                  {/* Orders List */}
                  <div className="space-y-4">
                    <h3 className="text-[10px] font-black uppercase text-neutral-400 tracking-widest border-b border-neutral-100 pb-2">Active Orders</h3>
                    {orders.filter(o => o.tableId === selectedTable.id && o.status === 'OPEN').length === 0 ? (
                      <div className="py-10 text-center opacity-20 uppercase font-black tracking-widest text-xs">No active orders</div>
                    ) : (
                      orders.filter(o => o.tableId === selectedTable.id && o.status === 'OPEN').map(order => (
                        <div key={order.id} className="space-y-3 bg-neutral-50 p-4 rounded-2xl border border-neutral-100">
                          <div className="flex justify-between items-center font-bold text-xs uppercase tracking-widest text-neutral-400">
                            <span>{order.id}</span>
                            <span>${order.total.toFixed(2)}</span>
                          </div>
                          <div className="space-y-3">
                            {order.items.map((item, i) => (
                              <div key={i} className="flex justify-between items-start">
                                <div className="flex gap-3">
                                  <div className="w-5 h-5 flex items-center justify-center bg-neutral-200 rounded text-[10px] font-bold">
                                    {item.quantity}
                                  </div>
                                  <div>
                                    <div className="text-sm font-bold">{item.name}</div>
                                    <Badge variant={item.status === 'VOIDED' ? 'neutral' : 'indigo'} className="text-[8px] py-0">{item.status}</Badge>
                                  </div>
                                </div>
                                {item.status !== 'VOIDED' && (
                                  <button onClick={() => cancelOrderItem(order.id, i)} className="text-red-400 hover:text-red-600 p-1">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="p-6 border-t border-neutral-100 flex flex-col gap-3">
                  <Button 
                    variant="primary" 
                    className="w-full py-4 bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-100" 
                    onClick={() => requestHelp()}
                    icon={AlertCircle}
                  >
                    Request Assistance
                  </Button>
                  <Button variant="outline" className="w-full" disabled={selectedTable.status === 'AVAILABLE'}>Pay Total</Button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Waiter Order Picking Modal */}
        <AnimatePresence>
          {showOrderModal && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowOrderModal(false)} className="fixed inset-0 bg-black/60 z-[60] backdrop-blur-md" />
              <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="fixed bottom-0 left-0 right-0 max-w-2xl mx-auto bg-white rounded-t-[3rem] z-[70] flex flex-col max-h-[85vh]">
                <div className="p-8 pb-4 flex justify-between items-center">
                  <h3 className="text-2xl font-black uppercase tracking-tight">New Order For T{selectedTable?.number}</h3>
                  <button onClick={() => setShowOrderModal(false)} className="p-2 bg-neutral-100 rounded-full"><X className="w-5 h-5" /></button>
                </div>

                <div className="flex-1 overflow-y-auto px-8 py-4 space-y-6 no-scrollbar">
                  {categories.map(cat => (
                    <div key={cat.id} className="space-y-4">
                      <h4 className="text-[10px] font-black uppercase text-neutral-400 tracking-widest">{cat.name}</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {items.filter(i => i.categoryId === cat.id).map(item => {
                          const isOutOfStock = item.stock !== undefined && item.stock <= 0;
                          return (
                            <div 
                              key={item.id} 
                              onClick={() => {
                                if (isOutOfStock) return;
                                setWaiterCart(prev => {
                                  const newCart = { ...prev };
                                  newCart[item.id] = (newCart[item.id] || 0) + 1;
                                  return newCart;
                                });
                              }}
                              className={`p-3 rounded-2xl border flex justify-between items-center cursor-pointer transition-all active:scale-95 ${isOutOfStock ? 'bg-neutral-50 opacity-50 border-neutral-200 cursor-not-allowed' : 'bg-neutral-50 border-neutral-100 hover:border-indigo-400'}`}
                            >
                              <div className="flex flex-col">
                                <div className="font-bold text-sm line-clamp-1">{item.name}</div>
                                {item.stock !== undefined && (
                                  <div className={`text-[9px] font-bold ${item.stock <= (item.minStock || 0) ? 'text-red-500' : 'text-neutral-400'}`}>
                                    {item.stock} in stock
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-neutral-400 font-bold">${item.price.toFixed(2)}</span>
                                {isOutOfStock ? (
                                  <Badge variant="neutral" className="text-[8px]">OOS</Badge>
                                ) : waiterCart[item.id] > 0 && (
                                  <Badge variant="indigo" className="rounded-full w-5 h-5 flex items-center justify-center p-0">{waiterCart[item.id]}</Badge>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-8 pt-4 border-t border-neutral-100 bg-neutral-50/50 flex items-center gap-6">
                  <div className="flex-1">
                    <div className="text-[10px] font-black uppercase text-neutral-400 tracking-widest mb-1">Total Items</div>
                    <div className="text-2xl font-black">{(Object.values(waiterCart) as number[]).reduce((a, b) => a + b, 0)} Items Selected</div>
                  </div>
                  <Button className="px-8 py-4 text-lg font-black uppercase tracking-widest" onClick={handleWaiterOrder} disabled={Object.keys(waiterCart).length === 0}>
                    Confirm & Send
                  </Button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </main>

      {/* Footer Nav */}
      <footer className="bg-white border-t border-neutral-200 px-8 py-4 flex justify-around">
        <button className="flex flex-col items-center gap-1 text-indigo-600">
          <ChevronRight className="w-6 h-6 rotate-90" />
          <span className="text-[10px] font-bold uppercase">Floor</span>
        </button>
        <button className="flex flex-col items-center gap-1 text-neutral-400">
          <Plus className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase">New Order</span>
        </button>
        <button className="flex flex-col items-center gap-1 text-neutral-400">
          <Users className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase">Tables</span>
        </button>
      </footer>
    </div>
  );
}
