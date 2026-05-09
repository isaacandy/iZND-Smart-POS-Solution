/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route, useNavigate } from 'react-router-dom';
import { CustomerView } from './components/CustomerView';
import { WaiterView } from './components/WaiterView';
import { CashierView } from './components/CashierView';
import { KitchenView } from './components/KitchenView';
import { AdminView } from './components/AdminView';
import { LoginView } from './components/LoginView';
import { motion, AnimatePresence } from 'motion/react';
import { AuthProvider } from './context/AuthContext';
import { useEffect } from 'react';
import { auth } from './lib/firebase';
import { signInAnonymously } from 'firebase/auth';

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="min-h-screen bg-neutral-50 text-neutral-900 font-sans selection:bg-indigo-100">
          <AnimatePresence mode="wait">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<LoginView />} />
              <Route path="/customer/:tableId" element={<CustomerView />} />
              <Route path="/waiter" element={<WaiterView />} />
              <Route path="/cashier" element={<CashierView />} />
              <Route path="/kitchen" element={<KitchenView />} />
              <Route path="/admin" element={<AdminView />} />
            </Routes>
          </AnimatePresence>
        </div>
      </Router>
    </AuthProvider>
  );
}

function Home() {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-6 space-y-8 max-w-2xl mx-auto text-center">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-4"
      >
        <div className="inline-block p-3 bg-indigo-600 rounded-2xl text-white mb-2">
          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-neutral-950">iZND POS & Growth</h1>
        <p className="text-lg text-neutral-600">The next-generation unified platform for modern hospitality.</p>
      </motion.div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
        <PersonaCard 
          title="Customer View" 
          desc="Scan QR, order & pay" 
          icon="icon-user" 
          onClick={() => navigate('/customer/T-01')}
          color="bg-blue-50 text-blue-700"
        />
        <PersonaCard 
          title="Waiter Dashboard" 
          desc="Manage tables & service" 
          icon="icon-tablet" 
          onClick={() => navigate('/waiter')}
          color="bg-emerald-50 text-emerald-700"
        />
        <PersonaCard 
          title="Cashier (Floor Command)" 
          desc="Command center & Printing" 
          icon="icon-monitor" 
          onClick={() => navigate('/cashier')}
          color="bg-indigo-50 text-indigo-700"
        />
        <PersonaCard 
          title="Kitchen (KDS)" 
          desc="Real-time order management" 
          icon="icon-chef-hat" 
          onClick={() => navigate('/kitchen')}
          color="bg-orange-50 text-orange-700"
        />
      </div>
      
      <button 
        onClick={() => navigate('/admin')}
        className="text-sm font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
      >
        Admin Configuration
      </button>
    </div>
  );
}

function PersonaCard({ title, desc, onClick, color }: any) {
  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`flex flex-col items-start p-6 rounded-2xl border border-neutral-200 bg-white shadow-sm hover:shadow-md transition-all text-left ${color}`}
    >
      <div className="font-bold text-lg mb-1">{title}</div>
      <div className="text-neutral-500 text-sm font-normal">{desc}</div>
    </motion.button>
  );
}
