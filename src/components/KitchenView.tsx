import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChefHat, Clock, CheckCircle2, AlertCircle, Filter, UtensilsCrossed, Timer } from 'lucide-react';
import { Button, Card, Badge } from './ui/Common';
import { Order, OrderItemStatus, Table } from '../types';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot, doc, updateDoc, where, orderBy, serverTimestamp, getDocs } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestoreUtils';
import { useAuth } from '../context/AuthContext';

const MOCK_ORDERS = [
  { id: 'ORD-101', table: '05', time: '12:20', items: [
    { name: 'Nasi Lemak Special', qty: 2, status: 'PREPARING' },
    { name: 'Teh Tarik', qty: 2, status: 'READY' }
  ]},
  { id: 'ORD-102', table: '03', time: '12:22', items: [
    { name: 'Char Kway Teow', qty: 1, status: 'SENT' },
    { name: 'Ice Kacang', qty: 1, status: 'SENT' }
  ]},
  { id: 'ORD-103', table: '01', time: '12:25', items: [
    { name: 'Mee Goreng Mamak', qty: 3, status: 'SENT' }
  ]},
];

export function KitchenView() {
  const { staffProfile } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [tables, setTables] = useState<{ [key: string]: string }>({});
  const [view, setView] = useState<'pending' | 'completed'>('pending');

  useEffect(() => {
    if (!staffProfile) return;

    // Tables to map tableId to tableName/number
    const unsubTables = onSnapshot(collection(db, 'tables'), (snap) => {
      const tableMap: { [key: string]: string } = {};
      snap.docs.forEach(doc => {
        tableMap[doc.id] = doc.data().number;
      });
      setTables(tableMap);
    });

    // Orders Listener
    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), where('status', '==', 'OPEN'), orderBy('createdAt', 'asc')),
      (snap) => {
        setOrders(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    return () => {
      unsubTables();
      unsubOrders();
    };
  }, [staffProfile]);

  const updateItemStatus = async (orderId: string, itemIdx: number) => {
    try {
      const orderRef = doc(db, 'orders', orderId);
      const order = orders.find(o => o.id === orderId);
      if (!order) return;
      
      const newItems = [...order.items];
      const statuses: OrderItemStatus[] = ['SENT', 'PREPARING', 'READY', 'SERVED'];
      const current = newItems[itemIdx].status as OrderItemStatus;
      
      if (current === 'VOIDED') return;

      const currentIdx = statuses.indexOf(current);
      const nextIdx = (currentIdx + 1) % statuses.length;
      newItems[itemIdx].status = statuses[nextIdx];

      await updateDoc(orderRef, { 
        items: newItems,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const markAllServed = async (orderId: string) => {
    try {
      const orderRef = doc(db, 'orders', orderId);
      const order = orders.find(o => o.id === orderId);
      if (!order) return;

      const newItems = order.items.map(item => ({
        ...item,
        status: item.status === 'VOIDED' ? 'VOIDED' : 'SERVED' as OrderItemStatus
      }));

      await updateDoc(orderRef, { 
        items: newItems,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#0F172A] text-white">
      {/* KDS Header */}
      <header className="bg-[#1E293B] p-6 flex items-center justify-between border-b border-white/5">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-orange-500 rounded-2xl flex items-center justify-center">
            <ChefHat className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight">KDS COMMAND</h1>
            <div className="flex items-center gap-2 opacity-60 text-xs font-bold">
              <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-emerald-500" /> KITCHEN_A ONLINE</span>
              <span>•</span>
              <span>12:28:45</span>
            </div>
          </div>
        </div>

        <div className="flex bg-[#0F172A] p-1.5 rounded-xl border border-white/5">
          <button 
            onClick={() => setView('pending')}
            className={`px-6 py-2 rounded-lg font-black text-sm uppercase tracking-wider transition-all ${view === 'pending' ? 'bg-orange-500 text-white' : 'text-neutral-500 hover:text-white'}`}
          >
            Active Orders (8)
          </button>
          <button 
            onClick={() => setView('completed')}
            className={`px-6 py-2 rounded-lg font-black text-sm uppercase tracking-wider transition-all ${view === 'completed' ? 'bg-orange-500 text-white' : 'text-neutral-500 hover:text-white'}`}
          >
            History
          </button>
        </div>
      </header>

      {/* Order Grid */}
      <main className="flex-1 overflow-x-auto overflow-y-hidden p-6">
        <div className="flex gap-6 h-full items-start">
          <AnimatePresence>
            {orders.map((order, idx) => (
              <motion.div
                key={order.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.1 }}
                className="w-80 flex-shrink-0 flex flex-col bg-[#1E293B] rounded-2xl border border-white/10 overflow-hidden h-full shadow-2xl"
              >
                {/* Order Meta */}
                <div className="p-4 bg-white/5 border-b border-white/10 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-[10px] font-black opacity-40 uppercase tracking-tighter">Table</span>
                    <span className="text-3xl font-black leading-none">{tables[order.tableId] || '??'}</span>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-black opacity-40 uppercase tracking-tighter mb-1">Created At</div>
                    <div className="flex items-center gap-2 font-mono text-xs font-bold text-orange-400">
                      <Clock className="w-4 h-4" />
                      {order.createdAt?.seconds ? new Date(order.createdAt.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '...'}
                    </div>
                  </div>
                </div>

                {/* Items List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {order.items.map((item, i) => (
                    <button 
                      key={i} 
                      onClick={() => updateItemStatus(order.id, i)}
                      className={`w-full text-left p-4 rounded-xl border transition-all relative overflow-hidden group ${getStatusBg(item.status)}`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-2xl font-black">{item.quantity}x</span>
                        <Badge variant={getItemStatusVariant(item.status)}>{item.status}</Badge>
                      </div>
                      <div className="text-lg font-bold leading-tight line-clamp-2">{item.name}</div>
                      
                      {/* Interactive Progress Bar background */}
                      <div className={`absolute bottom-0 left-0 h-1 bg-white/20 transition-all ${item.status === 'PREPARING' ? 'w-1/2' : item.status === 'READY' ? 'w-3/4' : item.status === 'SERVED' ? 'w-full' : 'w-0'}`} />
                    </button>
                  ))}
                </div>

                {/* Confirm Footer */}
                <div className="p-4 bg-white/5 border-t border-white/10">
                  <Button 
                    className="w-full bg-emerald-600 hover:bg-emerald-700 py-6 text-xl font-black uppercase tracking-widest"
                    onClick={() => markAllServed(order.id)}
                  >
                    All Served
                  </Button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {/* Quick Stats Column */}
          <div className="w-64 flex-shrink-0 space-y-4">
            <Card className="bg-[#1E293B] border-white/5 p-6 border-l-4 border-orange-500">
              <div className="text-xs font-black opacity-40 uppercase mb-4">Urgent Attention</div>
              <div className="space-y-4">
                <div className="flex justify-between items-center text-red-400">
                  <span className="font-bold">Table #04</span>
                  <span className="text-xs">22 MIN</span>
                </div>
                <div className="flex justify-between items-center text-orange-400">
                  <span className="font-bold">Table #02</span>
                  <span className="text-xs">15 MIN</span>
                </div>
              </div>
            </Card>
            <Card className="bg-[#1E293B] border-white/5 p-6">
              <div className="text-xs font-black opacity-40 uppercase mb-4">Kitchen Load</div>
              <div className="space-y-2">
                <div className="h-2 bg-[#0F172A] rounded-full overflow-hidden">
                  <div className="h-full bg-orange-500 w-3/4" />
                </div>
                <div className="text-[10px] font-bold text-right opacity-40 tracking-wider">75% CAPACITY</div>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}

function getStatusBg(status: string) {
  switch (status) {
    case 'SENT': return 'bg-white/5 border-white/10 hover:bg-white/10';
    case 'PREPARING': return 'bg-orange-500/20 border-orange-500/30 text-orange-200';
    case 'READY': return 'bg-emerald-500/20 border-emerald-500/30 text-emerald-100 opacity-60';
    default: return 'bg-white/5 border-white/10';
  }
}

function getItemStatusVariant(status: string): any {
  switch (status) {
    case 'SENT': return 'neutral';
    case 'PREPARING': return 'warning';
    case 'READY': return 'success';
    default: return 'neutral';
  }
}
