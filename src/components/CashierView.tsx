import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { LayoutDashboard, Printer, Receipt, Bell, Settings, Monitor, Activity, Power, MoreVertical, Search, Filter } from 'lucide-react';
import { Button, Card, Badge } from './ui/Common';
import { Table, StaffNotification, PrintJob, Order } from '../types';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot, doc, updateDoc, where, orderBy, addDoc, serverTimestamp } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestoreUtils';
import { useAuth } from '../context/AuthContext';

const MOCK_TABLES: Table[] = Array.from({ length: 12 }, (_, i) => ({
  id: `T${i+1}`,
  number: (i + 1).toString().padStart(2, '0'),
  status: i % 4 === 0 ? 'AVAILABLE' : i % 4 === 1 ? 'OCCUPIED' : i % 4 === 2 ? 'WAITING_FOR_FOOD' : 'PAID_PENDING_CLEARING' as any,
  capacity: 4
}));

const MOCK_PRINT_QUEUE: PrintJob[] = [
  { id: 'PJ1', type: 'KITCHEN_SLIP', status: 'PENDING', createdAt: new Date().toISOString(), content: { orderId: 'ORD-101', table: '05', items: ['Nasi Lemak', 'Teh Tarik'] } },
  { id: 'PJ2', type: 'RECEIPT', status: 'COMPLETED', createdAt: new Date().toISOString(), content: { orderId: 'ORD-099', total: 45.50 } },
];

export function CashierView() {
  const { staffProfile } = useAuth();
  const [printQueue, setPrintQueue] = useState<PrintJob[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [notifications, setNotifications] = useState<StaffNotification[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeTab, setActiveTab] = useState<'floor' | 'printing' | 'analytics'>('floor');

  useEffect(() => {
    if (!staffProfile) return;

    // Tables Listener
    const unsubTables = onSnapshot(collection(db, 'tables'), 
      (snap) => {
        setTables(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Table)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'tables')
    );

    // Print Jobs Listener
    const unsubPrint = onSnapshot(
      query(collection(db, 'printJobs'), orderBy('createdAt', 'desc')),
      (snap) => {
        setPrintQueue(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as PrintJob)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'printJobs')
    );

    // Notifications Listener
    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('status', '==', 'UNREAD'), orderBy('createdAt', 'desc')),
      (snap) => {
        setNotifications(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as StaffNotification)));
      }
    );

    // Active Orders Listener
    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), where('status', '==', 'OPEN')),
      (snap) => {
        setOrders(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      }
    );

    return () => {
      unsubTables();
      unsubPrint();
      unsubNotifs();
      unsubOrders();
    };
  }, [staffProfile]);

  const updateTableStatus = async (id: string, status: any) => {
    try {
      await updateDoc(doc(db, 'tables', id), { status });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tables/${id}`);
    }
  };

  const handlePrint = async (jobId: string) => {
    try {
      await updateDoc(doc(db, 'printJobs', jobId), { status: 'PRINTING' });
      // Simulate hardware delay
      setTimeout(async () => {
        await updateDoc(doc(db, 'printJobs', jobId), { status: 'COMPLETED' });
      }, 2000);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `printJobs/${jobId}`);
    }
  };

  return (
    <div className="flex h-screen bg-[#E4E3E0] text-[#141414] font-mono overflow-hidden">
      {/* Sidebar Navigation */}
      <aside className="w-20 bg-[#141414] text-[#E4E3E0] flex flex-col items-center py-8 border-r border-[#141414]">
        <div className="w-12 h-12 bg-indigo-600 rounded-xl mb-12 flex items-center justify-center font-bold text-xl">IZ</div>
        <nav className="flex-1 space-y-6">
          <SideItem icon={LayoutDashboard} active={activeTab === 'floor'} onClick={() => setActiveTab('floor')} />
          <SideItem icon={Printer} active={activeTab === 'printing'} onClick={() => setActiveTab('printing')} />
          <SideItem icon={Activity} active={activeTab === 'analytics'} onClick={() => setActiveTab('analytics')} />
          <SideItem icon={Settings} />
        </nav>
        <button className="p-3 text-red-500 hover:bg-red-500/10 rounded-xl transition-all">
          <Power className="w-6 h-6" />
        </button>
      </aside>

      {/* Control Panel (Left Sidebar) */}
      <div className="w-80 border-r border-[#141414]/10 flex flex-col">
        <div className="p-6 border-b border-[#141414]/10">
          <div className="italic text-xs opacity-50 uppercase tracking-widest mb-1">POS COMMAND</div>
          <h1 className="text-2xl font-bold tracking-tighter">FLOOR HUB</h1>
        </div>
        
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {/* System Status */}
          <section>
            <div className="col-header border-b border-[#141414]/10 pb-2 mb-4">SYSTEM STATUS</div>
            <div className="space-y-3">
              <StatusRow label="DB CLOUD" value="CONNECTED" status="success" />
              <StatusRow label="PRINTER A" value="ONLINE" status="success" />
              <StatusRow label="PRINTER B" value="LOW PAPER" status="warning" />
              <StatusRow label="KITCHEN" value="6 PENDING" status="info" />
            </div>
          </section>

          {/* Quick Actions */}
          <section>
            <div className="col-header border-b border-[#141414]/10 pb-2 mb-4">OPERATIONS</div>
            <div className="grid grid-cols-2 gap-2">
              <QuickBtn label="NEW TABLE" />
              <QuickBtn label="REPRINT" />
              <QuickBtn label="CLOSE DAY" />
              <QuickBtn label="REPORTS" />
            </div>
          </section>

          {/* Alerts */}
          <section>
            <div className="col-header border-b border-[#141414]/10 pb-2 mb-4">ACTIVE ALERTS</div>
            <div className="space-y-2">
              {notifications.map(notif => (
                <AlertItem key={notif.id} table={notif.tableName.split(' ')[1]} type={notif.type.split('_')[0]} time="1m" />
              ))}
              {notifications.length === 0 && <p className="text-[10px] opacity-20 text-center uppercase py-4">No active alerts</p>}
            </div>
          </section>
        </div>
      </div>

      {/* Main Floor Grid / Content */}
      <main className="flex-1 flex flex-col bg-white">
        <header className="p-6 border-b border-[#141414]/10 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex border border-[#141414]/10 bg-[#E4E3E0]/50 rounded-lg p-1">
              {['GRID VIEW', 'LIST VIEW'].map(view => (
                <button key={view} className="px-4 py-1 text-[10px] font-bold uppercase rounded transition-all hover:bg-white">{view}</button>
              ))}
            </div>
            <div className="flex items-center bg-[#E4E3E0]/30 rounded-lg px-3 py-1 gap-2 border border-[#141414]/5">
              <Search className="w-3 h-3 opacity-40" />
              <input type="text" placeholder="SEARCH TABLES..." className="bg-transparent border-none text-[10px] focus:ring-0 placeholder:opacity-30 uppercase font-bold" />
            </div>
          </div>
          <div className="flex gap-2">
            <Badge variant="indigo">FLOOR: 12 TABLES</Badge>
            <Badge variant="success">OPEN: 8</Badge>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-8">
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {tables.map(table => (
              <div key={table.id} className="group relative border border-[#141414]/10 p-6 hover:bg-[#141414] hover:text-[#E4E3E0] transition-all cursor-pointer">
                <div className="flex justify-between items-start mb-10">
                  <span className="text-4xl font-black">#{table.number}</span>
                  <div className={`w-3 h-3 rounded-full ${getTableDot(table.status)}`} />
                </div>
                <div className="space-y-4">
                  <div className="italic text-[10px] opacity-50 uppercase tracking-tighter col-header">{table.status.replace(/_/g, ' ')}</div>
                  {table.status !== 'AVAILABLE' && (
                    <div className="flex flex-col gap-1">
                      <div className="text-[10px] font-bold flex justify-between">
                        <span>CUR. ORDER</span> 
                        <span>${orders.filter(o => o.tableId === table.id).reduce((a, b) => a + b.total, 0).toFixed(2)}</span>
                      </div>
                    </div>
                  )}
                  {table.status === 'PAID_PENDING_CLEARING' && (
                    <button 
                      onClick={(e) => { e.stopPropagation(); updateTableStatus(table.id, 'AVAILABLE'); }}
                      className="w-full bg-[#E4E3E0] text-[#141414] py-1 text-[8px] font-black uppercase mt-2 group-hover:bg-indigo-500 group-hover:text-white"
                    >
                      CONFIRM CLEAR
                    </button>
                  )}
                </div>
                {/* Visual grid decor to feel techy */}
                <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-[#141414]/5 group-hover:border-[#E4E3E0]/20" />
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Right Column: Print Jobs & Queue (Dual Screen feel) */}
      <div className="w-96 bg-[#141414] text-[#E4E3E0] border-l border-[#141414] flex flex-col">
        <header className="p-6 border-b border-[#E4E3E0]/10 flex items-center justify-between">
          <div>
            <div className="italic text-[10px] opacity-40 uppercase mb-1 font-bold">HARDWARE HUB</div>
            <h3 className="font-bold tracking-tight">PRINT QUEUE</h3>
          </div>
          <Printer className="w-5 h-5 opacity-40" />
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {printQueue.map(job => (
            <div key={job.id} className={`border p-4 transition-all ${job.status === 'PRINTING' ? 'border-indigo-500 bg-indigo-500/10' : 'border-[#E4E3E0]/10'}`}>
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-2">
                  <Receipt className="w-3 h-3 opacity-50" />
                  <span className="text-[10px] font-black uppercase tracking-widest">{job.type}</span>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${getStatusStyle(job.status)}`}>
                  {job.status}
                </span>
              </div>
              <div className="space-y-1 mb-4">
                <div className="text-[10px] opacity-60">ORDER: {job.content.orderId}</div>
                <div className="text-[10px] opacity-60">TARGET: {job.type === 'KITCHEN_SLIP' ? 'KITCHEN_B' : 'MAIN_PRINTER'}</div>
              </div>
              {job.status === 'PENDING' && (
                <button 
                  onClick={() => handlePrint(job.id)}
                  className="w-full py-2 bg-white text-black text-[10px] font-bold uppercase transition-all hover:bg-neutral-200"
                >
                  FORCE PRINT
                </button>
              )}
            </div>
          ))}
          {printQueue.length === 0 && (
            <div className="py-20 text-center opacity-30 text-[10px] uppercase font-bold tracking-tighter">Queue Empty</div>
          )}
        </div>

        <div className="p-6 border-t border-[#E4E3E0]/10 bg-indigo-600/5">
          <div className="flex justify-between items-center mb-4">
            <span className="text-[10px] font-bold opacity-50">HUB UPTIME</span>
            <span className="text-[10px] font-bold">12:45:02</span>
          </div>
          <Button variant="outline" className="w-full bg-transparent text-[#E4E3E0] border-[#E4E3E0]/20 hover:bg-[#E4E3E0] hover:text-[#141414]">
            SYSTEM DIAGNOSTIC
          </Button>
        </div>
      </div>
    </div>
  );
}

function SideItem({ icon: Icon, active, onClick }: any) {
  return (
    <button 
      onClick={onClick}
      className={`p-3 rounded-xl transition-all ${active ? 'bg-indigo-600 text-white' : 'text-neutral-500 hover:text-[#E4E3E0]'}`}
    >
      <Icon className="w-6 h-6" />
    </button>
  );
}

function StatusRow({ label, value, status }: any) {
  const colors = {
    success: 'text-emerald-500',
    warning: 'text-amber-500',
    error: 'text-red-500',
    info: 'text-indigo-400'
  };
  return (
    <div className="flex justify-between items-center text-[10px] font-bold border-b border-[#141414]/5 pb-1">
      <span className="opacity-40">{label}</span>
      <span className={colors[status as keyof typeof colors]}>{value}</span>
    </div>
  );
}

function QuickBtn({ label }: { label: string }) {
  return (
    <button className="p-3 border border-[#141414]/10 text-[10px] font-bold uppercase hover:bg-[#141414] hover:text-[#E4E3E0] transition-all text-center">
      {label}
    </button>
  );
}

function AlertItem({ table, type, time }: any) {
  return (
    <div className="p-3 bg-red-500/5 border border-red-500/20 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <span className="text-xs font-black text-red-600">#{table}</span>
        <span className="text-[10px] font-bold text-red-700 opacity-80 uppercase">{type}</span>
      </div>
      <span className="text-[9px] font-bold opacity-40">{time} AGO</span>
    </div>
  );
}

function getTableDot(status: string) {
  switch (status) {
    case 'AVAILABLE': return 'bg-emerald-500';
    case 'OCCUPIED': return 'bg-indigo-500 shadow-[0_0_10px_rgba(79,70,229,0.5)]';
    case 'WAITING_FOR_FOOD': return 'bg-amber-500';
    case 'PAID_PENDING_CLEARING': return 'bg-purple-500';
    default: return 'bg-neutral-300';
  }
}

function getStatusStyle(status: string) {
  switch (status) {
    case 'PENDING': return 'bg-neutral-700 text-neutral-300';
    case 'PRINTING': return 'bg-indigo-500 text-white animate-pulse';
    case 'COMPLETED': return 'bg-emerald-500/20 text-emerald-500';
    default: return '';
  }
}
