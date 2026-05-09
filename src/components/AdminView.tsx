import React, { useState, useEffect } from 'react';
import { Settings, Users, Database, Printer, CreditCard, Shield, ChevronRight, Save, Trash2, Plus, Edit2, Search, RefreshCw, X, Check } from 'lucide-react';
import { Button, Card, Badge } from './ui/Common';
import { MenuItem, Category, MenuOption, PrinterSettings } from '../types';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot, doc, updateDoc, deleteDoc, addDoc, serverTimestamp, orderBy, getDocs, writeBatch, setDoc } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestoreUtils';
import { MOCK_ITEMS, MOCK_CATEGORIES } from '../data/mockData';
import { useAuth } from '../context/AuthContext';

const INITIAL_MENU: MenuItem[] = [
  { id: '1', name: 'Nasi Lemak Special', price: 15.90, categoryId: 'cat1', description: 'Fragrant coconut rice served with fried chicken, sambal, and egg.', isAvailable: true },
  { id: '2', name: 'Teh Tarik', price: 3.50, categoryId: 'cat2', description: 'Classic pulled milk tea.', isAvailable: true },
  { id: '3', name: 'Char Kway Teow', price: 12.00, categoryId: 'cat1', description: 'Wok-fried flat noodles with prawns and cockles.', isAvailable: true },
];

export function AdminView() {
  const { staffProfile } = useAuth();
  const [activeTab, setActiveTab ] = useState<'general' | 'staff' | 'printers' | 'menu'>('general');
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuSearchQuery, setMenuSearchQuery] = useState('');
  const [showMenuModal, setShowMenuModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);
  const [printerSettings, setPrinterSettings] = useState<PrinterSettings>({
    primaryPrinter: { 
      name: 'Main POS Printer', 
      host: '192.168.1.100',
      connectionType: 'LAN',
      paperSize: '80mm', 
      printSpeed: 'FAST', 
      isActive: true 
    },
    secondaryPrinter: { 
      name: 'Kitchen B Printer', 
      host: '192.168.1.101',
      connectionType: 'LAN',
      paperSize: '58mm', 
      printSpeed: 'NORMAL', 
      isActive: false 
    },
  });

  const [kdsSettings, setKdsSettings] = useState({
    autoRefreshInterval: 30,
    showVoidedOrders: false,
    alertOnLateOrders: true,
    lateThresholdMinutes: 15
  });

  const [editingItemOptions, setEditingItemOptions] = useState<MenuOption[]>([]);

  useEffect(() => {
    if (!staffProfile || staffProfile.role !== 'ADMIN') return;

    // Menu Items Listener
    const unsubItems = onSnapshot(collection(db, 'items'), 
      (snap) => {
        setMenuItems(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as MenuItem)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'items')
    );

    // Categories Listener
    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), orderBy('index', 'asc')),
      (snap) => {
        setCategories(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'categories')
    );

    // Printer Settings Listener
    const unsubSettings = onSnapshot(doc(db, 'settings', 'printers'), (snap) => {
      if (snap.exists()) {
        setPrinterSettings(snap.data() as any);
      }
    });

    // KDS Settings Listener
    const unsubKds = onSnapshot(doc(db, 'settings', 'kds'), (snap) => {
      if (snap.exists()) {
        setKdsSettings(snap.data() as any);
      }
    });

    return () => {
      unsubItems();
      unsubCats();
      unsubSettings();
      unsubKds();
    };
  }, [staffProfile]);

  const savePrinterSettings = async () => {
    try {
      await setDoc(doc(db, 'settings', 'printers'), printerSettings);
      await setDoc(doc(db, 'settings', 'kds'), kdsSettings);
      alert('Global configuration updated successfully.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/config');
    }
  };

  const testPrint = (printerName: string) => {
    alert(`Sending test page to ${printerName}... Please check the hardware.`);
  };

  const saveAllSettings = async () => {
    try {
      await setDoc(doc(db, 'settings', 'printers'), printerSettings);
      await setDoc(doc(db, 'settings', 'kds'), kdsSettings);
      alert('Settings published to all terminals!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/global');
    }
  };

  const deleteMenuItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'items', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `items/${id}`);
    }
  };

  const seedData = async () => {
    setIsSeeding(true);
    try {
      const batch = writeBatch(db);
      
      // Clear existing first? Usually we just add if empty.
      // But for a POS, we often have a setup script.
      
      for (const cat of MOCK_CATEGORIES) {
        const catRef = doc(collection(db, 'categories'), cat.id);
        batch.set(catRef, { name: cat.name, index: cat.index });
      }

      for (const item of MOCK_ITEMS) {
        const itemRef = doc(collection(db, 'items'), item.id);
        batch.set(itemRef, {
          name: item.name,
          price: item.price,
          categoryId: item.categoryId,
          description: item.description,
          isAvailable: true,
          stock: 100,
          minStock: 10
        });
      }

      // Add some sample tables
      const sampleTables = [
        { number: '01', status: 'AVAILABLE', capacity: 4 },
        { number: '02', status: 'AVAILABLE', capacity: 2 },
        { number: '03', status: 'AVAILABLE', capacity: 6 },
        { number: '04', status: 'AVAILABLE', capacity: 4 },
        { number: '05', status: 'AVAILABLE', capacity: 2 },
      ];

      for (const table of sampleTables) {
        batch.set(doc(collection(db, 'tables')), table);
      }

      await batch.commit();
      alert("Demo data seeded successfully!");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed');
    } finally {
      setIsSeeding(false);
    }
  };

  const closeModal = () => {
    setShowMenuModal(false);
    setShowCategoryModal(false);
    setEditingItem(null);
    setEditingCategory(null);
    setEditingItemOptions([]);
  };

  const handleEditItem = (item: MenuItem) => {
    setEditingItem(item);
    setEditingItemOptions(item.options || []);
    setShowMenuModal(true);
  };

  const handleEditCategory = (cat: Category) => {
    setEditingCategory(cat);
    setShowCategoryModal(true);
  };

  const addOption = () => {
    const newOption: MenuOption = {
      id: Math.random().toString(36).substring(2, 9),
      name: '',
      price: 0,
      isDefault: false,
      groupName: 'General',
      isMultiSelect: false
    };
    setEditingItemOptions([...editingItemOptions, newOption]);
  };

  const updateOption = (id: string, field: keyof MenuOption, value: any) => {
    setEditingItemOptions(prev => prev.map(opt => 
      opt.id === id ? { ...opt, [field]: value } : opt
    ));
  };

  const removeOption = (id: string) => {
    setEditingItemOptions(prev => prev.filter(opt => opt.id !== id));
  };

  const saveCategory = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const catData = {
      name: formData.get('name') as string,
      index: parseInt(formData.get('index') as string) || 0,
    };

    try {
      if (editingCategory) {
        const docRef = doc(db, 'categories', editingCategory.id);
        await updateDoc(docRef, { ...catData, updatedAt: serverTimestamp() });
      } else {
        const docRef = collection(db, 'categories');
        await addDoc(docRef, { 
          ...catData, 
          createdAt: serverTimestamp() 
        });
      }
      closeModal();
    } catch (error) {
      handleFirestoreError(error, editingCategory ? OperationType.UPDATE : OperationType.CREATE, 'categories');
    }
  };

  const deleteCategory = async (id: string) => {
    if (!confirm('Are you sure you want to delete this category? Items in this category will remain but without a parent category.')) return;
    try {
      await deleteDoc(doc(db, 'categories', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'categories');
    }
  };

  const saveMenuItem = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const itemData = {
      name: formData.get('name') as string,
      price: parseFloat(formData.get('price') as string),
      categoryId: formData.get('category') as string,
      description: formData.get('description') as string,
      isAvailable: true,
      isPromo: formData.get('isPromo') === 'on',
      stock: parseInt(formData.get('stock') as string) || 0,
      minStock: parseInt(formData.get('minStock') as string) || 0,
      options: editingItemOptions.filter(opt => opt.name.trim() !== '')
    };

    try {
      if (editingItem) {
        await updateDoc(doc(db, 'items', editingItem.id), itemData);
      } else {
        await addDoc(collection(db, 'items'), itemData);
      }
      closeModal();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'items');
    }
  };

  const filteredMenuItems = menuItems.filter(item => 
    item.name.toLowerCase().includes(menuSearchQuery.toLowerCase()) || 
    item.description?.toLowerCase().includes(menuSearchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-neutral-50 flex">
      {/* Admin Sidebar */}
      <aside className="w-64 bg-white border-r border-neutral-200 flex flex-col">
        <div className="p-6 border-b border-neutral-100 italic font-black text-indigo-600 tracking-tighter text-2xl">
          iZND ADMIN
        </div>
        <nav className="flex-1 p-4 space-y-1">
          <AdminNavItem icon={Settings} label="General Settings" active={activeTab === 'general'} onClick={() => setActiveTab('general')} />
          <AdminNavItem icon={Users} label="Staff Management" active={activeTab === 'staff'} onClick={() => setActiveTab('staff')} />
          <AdminNavItem icon={Printer} label="Printers & KDS" active={activeTab === 'printers'} onClick={() => setActiveTab('printers')} />
          <AdminNavItem icon={Database} label="Menu & Inventory" active={activeTab === 'menu'} onClick={() => setActiveTab('menu')} />
          <AdminNavItem icon={CreditCard} label="Payments & Tax" />
          <AdminNavItem icon={Shield} label="Security" />
        </nav>
        <div className="p-4 border-t border-neutral-100">
          <Button variant="ghost" className="w-full justify-start text-neutral-500">
            v2.1.0 Build 992
          </Button>
        </div>
      </aside>

      {/* Admin Content */}
      <main className="flex-1 overflow-y-auto p-12 max-w-5xl">
        <header className="mb-12 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-black text-neutral-950 tracking-tight mb-2 uppercase">
              {activeTab.replace(/_/g, ' ')}
            </h1>
            <p className="text-neutral-500 font-medium">Configure your platform core logic and operations.</p>
          </div>
          <Button icon={Save} onClick={saveAllSettings}>Save Changes</Button>
        </header>

        {activeTab === 'general' && (
          <div className="space-y-8">
            <section className="space-y-4">
              <div className="flex justify-between items-center px-1">
                <h3 className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Database Setup</h3>
                <Button 
                  size="sm" 
                  variant="outline" 
                  icon={RefreshCw} 
                  onClick={seedData}
                  disabled={isSeeding}
                >
                  {isSeeding ? 'Seeding...' : 'Reset to Demo Data'}
                </Button>
              </div>
              <Card className="p-6">
                <p className="text-sm text-neutral-500 mb-4">Populate the database with sample menu items and tables for demonstration.</p>
                <div className="text-xs bg-amber-50 text-amber-700 p-3 rounded-lg border border-amber-100">
                  <strong>Note:</strong> This will create duplicates if already seeded. Use only on fresh projects.
                </div>
              </Card>
            </section>
            <section className="space-y-4">
              <h3 className="text-xs font-bold text-neutral-400 uppercase tracking-widest px-1">Venue Identity</h3>
              <Card className="p-6 space-y-6">
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-neutral-700">Venue Name</label>
                    <input type="text" className="w-full px-4 py-2 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 focus:outline-none" defaultValue="Kuala Lumpur Central Branch" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-neutral-700">Currency</label>
                    <select className="w-full px-4 py-2 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 focus:outline-none">
                      <option>MYR (RM)</option>
                      <option>USD ($)</option>
                      <option>SGD (S$)</option>
                    </select>
                  </div>
                </div>
              </Card>
            </section>

            <section className="space-y-4">
              <h3 className="text-xs font-bold text-neutral-400 uppercase tracking-widest px-1">Kitchen Workflow</h3>
              <Card className="p-6 space-y-4">
                <div className="flex items-center justify-between p-4 bg-neutral-50 rounded-xl border border-neutral-100">
                  <div>
                    <div className="font-bold">Digital KDS Only</div>
                    <div className="text-xs text-neutral-500">Disable all physical chits, manage purely via screen.</div>
                  </div>
                  <Toggle active={false} />
                </div>
                <div className="flex items-center justify-between p-4 bg-neutral-50 rounded-xl border border-neutral-100">
                  <div>
                    <div className="font-bold">Hybrid Mode</div>
                    <div className="text-xs text-neutral-500">Auto-print chits AND display on KDS screen.</div>
                  </div>
                  <Toggle active={true} />
                </div>
              </Card>
            </section>
          </div>
        )}

        {activeTab === 'staff' && (
          <section className="space-y-4">
            <div className="flex justify-between items-center px-1">
              <h3 className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Active Staff</h3>
              <Button size="sm" variant="outline">Add New User</Button>
            </div>
            <Card className="overflow-hidden border-neutral-200 shadow-none">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-neutral-100 border-b border-neutral-200">
                    <th className="px-6 py-3 text-xs font-bold text-neutral-500 uppercase tracking-widest">Name</th>
                    <th className="px-6 py-3 text-xs font-bold text-neutral-500 uppercase tracking-widest">Role</th>
                    <th className="px-6 py-3 text-xs font-bold text-neutral-500 uppercase tracking-widest">PIN</th>
                    <th className="px-6 py-3 text-xs font-bold text-neutral-500 uppercase tracking-widest text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  <StaffRow name="Ahmad Zaki" role="CASHIER" pin="****" />
                  <StaffRow name="Siti Aminah" role="WAITER" pin="****" />
                  <StaffRow name="Chef Tan" role="KITCHEN" pin="****" />
                  <StaffRow name="Admin User" role="ADMIN" pin="****" />
                </tbody>
              </table>
            </Card>
          </section>
        )}

        {activeTab === 'printers' && (
          <div className="space-y-8">
            <header className="flex justify-between items-center bg-indigo-600 p-8 rounded-3xl text-white shadow-xl shadow-indigo-100">
              <div>
                <h3 className="text-2xl font-black uppercase tracking-tight">System Infrastructure</h3>
                <p className="text-indigo-100 text-sm font-medium">Control printers, KDS terminals and network routing.</p>
              </div>
              <Button 
                onClick={savePrinterSettings} 
                className="bg-white text-indigo-600 hover:bg-indigo-50 border-none shadow-lg px-8"
              >
                Sync Configuration
              </Button>
            </header>

            <section className="space-y-6">
              <div className="flex justify-between items-center px-1">
                <h3 className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Printer Network</h3>
                <Badge variant="success">Cloud Connected</Badge>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Primary Printer */}
                <Card className="p-8 space-y-6 relative overflow-hidden group hover:border-indigo-200 transition-all border-2 border-transparent">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 shadow-sm">
                        <Printer className="w-7 h-7" />
                      </div>
                      <div>
                        <h4 className="font-black text-xl leading-tight">Primary Printer</h4>
                        <p className="text-[10px] text-neutral-400 font-black uppercase tracking-[0.2em]">Front of House / Receipts</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <Button variant="ghost" size="sm" onClick={() => testPrint(printerSettings.primaryPrinter.name)} className="text-[10px] font-black">TEST</Button>
                      <Toggle 
                        active={printerSettings.primaryPrinter.isActive} 
                        onClick={() => setPrinterSettings(prev => ({ 
                          ...prev, 
                          primaryPrinter: { ...prev.primaryPrinter, isActive: !prev.primaryPrinter.isActive } 
                        }))} 
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-5 pt-6 border-t border-neutral-100">
                    <div className="grid grid-cols-1 gap-4">
                       <div className="space-y-1.5">
                         <label className="text-[10px] font-black uppercase text-neutral-400">Hardware Friendly Name</label>
                         <input 
                           type="text" 
                           value={printerSettings.primaryPrinter.name}
                           onChange={(e) => setPrinterSettings(prev => ({ 
                             ...prev, 
                             primaryPrinter: { ...prev.primaryPrinter, name: e.target.value } 
                           }))}
                           className="w-full px-4 py-3 rounded-2xl bg-neutral-50 border-none focus:ring-2 focus:ring-indigo-500 focus:outline-none font-bold" 
                           placeholder="e.g. Counter-POS-01"
                         />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase text-neutral-400">Communication</label>
                        <select 
                          value={printerSettings.primaryPrinter.connectionType}
                          onChange={(e) => setPrinterSettings(prev => ({ 
                            ...prev, 
                            primaryPrinter: { ...prev.primaryPrinter, connectionType: e.target.value as any } 
                          }))}
                          className="w-full px-4 py-3 rounded-2xl bg-neutral-50 border-none focus:ring-2 focus:ring-indigo-500 focus:outline-none font-bold"
                        >
                          <option value="LAN">IP (Ethernet/WiFi)</option>
                          <option value="USB">Direct USB</option>
                          <option value="BT">Bluetooth LE</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase text-neutral-400">Network Address</label>
                        <input 
                          type="text" 
                          value={printerSettings.primaryPrinter.host}
                          onChange={(e) => setPrinterSettings(prev => ({ 
                            ...prev, 
                            primaryPrinter: { ...prev.primaryPrinter, host: e.target.value } 
                          }))}
                          className="w-full px-4 py-3 rounded-2xl bg-neutral-50 border-none focus:ring-2 focus:ring-indigo-500 focus:outline-none font-mono text-xs font-bold" 
                          placeholder="192.168.x.x"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase text-neutral-400">Stock Size</label>
                        <select 
                          value={printerSettings.primaryPrinter.paperSize}
                          onChange={(e) => setPrinterSettings(prev => ({ 
                            ...prev, 
                            primaryPrinter: { ...prev.primaryPrinter, paperSize: e.target.value as any } 
                          }))}
                          className="w-full px-4 py-3 rounded-2xl bg-neutral-50 border-none focus:ring-2 focus:ring-indigo-500 focus:outline-none font-bold"
                        >
                          <option value="58mm">58mm (Narrow)</option>
                          <option value="80mm">80mm (Standard)</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase text-neutral-400">Engine Speed</label>
                        <select 
                          value={printerSettings.primaryPrinter.printSpeed}
                          onChange={(e) => setPrinterSettings(prev => ({ 
                            ...prev, 
                            primaryPrinter: { ...prev.primaryPrinter, printSpeed: e.target.value as any } 
                          }))}
                          className="w-full px-4 py-3 rounded-2xl bg-neutral-50 border-none focus:ring-2 focus:ring-indigo-500 focus:outline-none font-bold"
                        >
                          <option value="FAST">Turbo (300mm/s)</option>
                          <option value="NORMAL">Standard</option>
                          <option value="SLOW">Silent Mode</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Secondary Printer */}
                <Card className="p-8 space-y-6 relative overflow-hidden group hover:border-orange-200 transition-all border-2 border-transparent">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-orange-50 rounded-2xl flex items-center justify-center text-orange-600 shadow-sm">
                        <Printer className="w-7 h-7" />
                      </div>
                      <div>
                        <h4 className="font-black text-xl leading-tight">Secondary Printer</h4>
                        <p className="text-[10px] text-neutral-400 font-black uppercase tracking-[0.2em]">Kitchen / Back of House</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <Button variant="ghost" size="sm" onClick={() => testPrint(printerSettings.secondaryPrinter.name)} className="text-[10px] font-black">TEST</Button>
                      <Toggle 
                        active={printerSettings.secondaryPrinter.isActive} 
                        onClick={() => setPrinterSettings(prev => ({ 
                          ...prev, 
                          secondaryPrinter: { ...prev.secondaryPrinter, isActive: !prev.secondaryPrinter.isActive } 
                        }))} 
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-5 pt-6 border-t border-neutral-100">
                    <div className="grid grid-cols-1 gap-4">
                       <div className="space-y-1.5">
                         <label className="text-[10px] font-black uppercase text-neutral-400">Hardware Friendly Name</label>
                         <input 
                           type="text" 
                           value={printerSettings.secondaryPrinter.name}
                           onChange={(e) => setPrinterSettings(prev => ({ 
                             ...prev, 
                             secondaryPrinter: { ...prev.secondaryPrinter, name: e.target.value } 
                           }))}
                           className="w-full px-4 py-3 rounded-2xl bg-neutral-50 border-none focus:ring-2 focus:ring-indigo-500 focus:outline-none font-bold" 
                           placeholder="e.g. Kitchen-Pass"
                         />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase text-neutral-400">Communication</label>
                        <select 
                          value={printerSettings.secondaryPrinter.connectionType}
                          onChange={(e) => setPrinterSettings(prev => ({ 
                            ...prev, 
                            secondaryPrinter: { ...prev.secondaryPrinter, connectionType: e.target.value as any } 
                          }))}
                          className="w-full px-4 py-3 rounded-2xl bg-neutral-50 border-none focus:ring-2 focus:ring-indigo-500 focus:outline-none font-bold"
                        >
                          <option value="LAN">IP (Ethernet/WiFi)</option>
                          <option value="USB">Direct USB</option>
                          <option value="BT">Bluetooth LE</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase text-neutral-400">Network Address</label>
                        <input 
                          type="text" 
                          value={printerSettings.secondaryPrinter.host}
                          onChange={(e) => setPrinterSettings(prev => ({ 
                            ...prev, 
                            secondaryPrinter: { ...prev.secondaryPrinter, host: e.target.value } 
                          }))}
                          className="w-full px-4 py-3 rounded-2xl bg-neutral-50 border-none focus:ring-2 focus:ring-indigo-500 focus:outline-none font-mono text-xs font-bold" 
                          placeholder="192.168.x.x"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase text-neutral-400">Stock Size</label>
                        <select 
                          value={printerSettings.secondaryPrinter.paperSize}
                          onChange={(e) => setPrinterSettings(prev => ({ 
                            ...prev, 
                            secondaryPrinter: { ...prev.secondaryPrinter, paperSize: e.target.value as any } 
                          }))}
                          className="w-full px-4 py-3 rounded-2xl bg-neutral-50 border-none focus:ring-2 focus:ring-indigo-500 focus:outline-none font-bold"
                        >
                          <option value="58mm">58mm (Narrow)</option>
                          <option value="80mm">80mm (Standard)</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase text-neutral-400">Engine Speed</label>
                        <select 
                          value={printerSettings.secondaryPrinter.printSpeed}
                          onChange={(e) => setPrinterSettings(prev => ({ 
                            ...prev, 
                            secondaryPrinter: { ...prev.secondaryPrinter, printSpeed: e.target.value as any } 
                          }))}
                          className="w-full px-4 py-3 rounded-2xl bg-neutral-50 border-none focus:ring-2 focus:ring-indigo-500 focus:outline-none font-bold"
                        >
                          <option value="FAST">Turbo (300mm/s)</option>
                          <option value="NORMAL">Standard</option>
                          <option value="SLOW">Silent Mode</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </Card>
              </div>
            </section>

            <section className="space-y-6">
              <h3 className="text-xs font-bold text-neutral-400 uppercase tracking-widest px-1">KDS Terminal Behavior</h3>
              <Card className="p-8 space-y-6">
                <div className="grid grid-cols-2 gap-12">
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-neutral-900">Auto-Refresh Screen</div>
                        <div className="text-xs text-neutral-500">Seconds between background data checks.</div>
                      </div>
                      <input 
                        type="number" 
                        value={kdsSettings.autoRefreshInterval}
                        onChange={(e) => setKdsSettings(prev => ({ ...prev, autoRefreshInterval: parseInt(e.target.value) }))}
                        className="w-16 px-3 py-2 bg-neutral-50 rounded-xl border-none text-center font-bold"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-neutral-900">Show Voided Orders</div>
                        <div className="text-xs text-neutral-500">Keep VOIDED items on screen for reference.</div>
                      </div>
                      <Toggle 
                        active={kdsSettings.showVoidedOrders} 
                        onClick={() => setKdsSettings(prev => ({ ...prev, showVoidedOrders: !prev.showVoidedOrders }))} 
                      />
                    </div>
                  </div>
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-neutral-900">Urgency Alerts</div>
                        <div className="text-xs text-neutral-500">Highlight orders that exceed preparation time.</div>
                      </div>
                      <Toggle 
                        active={kdsSettings.alertOnLateOrders} 
                        onClick={() => setKdsSettings(prev => ({ ...prev, alertOnLateOrders: !prev.alertOnLateOrders }))} 
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-neutral-900">Late Threshold</div>
                        <div className="text-xs text-neutral-500">Minutes before order is marked as 'LATE'.</div>
                      </div>
                      <input 
                        type="number" 
                        value={kdsSettings.lateThresholdMinutes}
                        onChange={(e) => setKdsSettings(prev => ({ ...prev, lateThresholdMinutes: parseInt(e.target.value) }))}
                        className="w-16 px-3 py-2 bg-neutral-50 rounded-xl border-none text-center font-bold"
                      />
                    </div>
                  </div>
                </div>
              </Card>
            </section>
          </div>
        )}

        {activeTab === 'menu' && (
          <section className="space-y-6">
            <div className="flex border-b border-neutral-200 gap-6">
              <button className="pb-3 border-b-2 border-indigo-600 text-indigo-600 text-xs font-black uppercase tracking-widest">Master Menu</button>
              <button className="pb-3 text-neutral-400 text-xs font-black uppercase tracking-widest hover:text-neutral-600 transition-colors">Availability</button>
              <button className="pb-3 text-neutral-400 text-xs font-black uppercase tracking-widest hover:text-neutral-600 transition-colors">Taxonony</button>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex gap-2">
                <Button 
                  icon={Plus} 
                  onClick={() => setShowMenuModal(true)}
                  className="shadow-lg shadow-indigo-100"
                >
                  Create Item
                </Button>
                <Button 
                  variant="outline"
                  icon={Plus} 
                  onClick={() => setShowCategoryModal(true)}
                >
                  New Category
                </Button>
                <Button 
                  variant="outline" 
                  icon={RefreshCw} 
                  onClick={seedData}
                  disabled={isSeeding}
                >
                  {isSeeding ? 'Seeding...' : 'Seed Data'}
                </Button>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                <input 
                  type="text" 
                  placeholder="Search item name..." 
                  value={menuSearchQuery}
                  onChange={(e) => setMenuSearchQuery(e.target.value)}
                  className="pl-10 pr-4 py-2 bg-white border border-neutral-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none w-full md:w-64 font-medium"
                />
              </div>
            </div>

            <div className="space-y-12">
              {categories.slice().sort((a, b) => (a.index || 0) - (b.index || 0)).map((cat) => (
                <div key={cat.id} className="space-y-4">
                  <div className="flex items-center justify-between px-2">
                    <div className="flex items-center gap-3">
                      <h3 className="font-black text-2xl uppercase tracking-tighter text-neutral-900">{cat.name}</h3>
                      <Badge variant="neutral">{menuItems.filter(i => i.categoryId === cat.id).length} Items</Badge>
                    </div>
                    <div className="flex gap-1">
                      <button 
                        onClick={() => handleEditCategory(cat)}
                        className="p-2 hover:bg-neutral-100 rounded-lg text-neutral-400 hover:text-indigo-600 transition-colors"
                        title="Edit Category"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => deleteCategory(cat.id)}
                        className="p-2 hover:bg-neutral-100 rounded-lg text-neutral-400 hover:text-red-500 transition-colors"
                        title="Delete Category"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-3">
                    {filteredMenuItems.filter(i => i.categoryId === cat.id).map(item => {
                      const isLowStock = item.stock !== undefined && item.minStock !== undefined && item.stock <= item.minStock;
                      return (
                        <div key={item.id}>
                          <Card className={`p-3 flex items-center justify-between group border-2 ${isLowStock ? 'border-red-100 bg-red-50/30' : 'border-transparent hover:border-neutral-100'}`}>
                            <div className="flex items-center gap-4 flex-1">
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isLowStock ? 'bg-red-100 text-red-600' : 'bg-neutral-100 text-neutral-400'}`}>
                                <Database className="w-5 h-5" />
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <div className="font-bold text-neutral-900">{item.name}</div>
                                  {isLowStock && <Badge variant="error" className="animate-pulse py-0 h-4">Low</Badge>}
                                  {item.isPromo && <Badge variant="indigo" className="py-0 h-4 uppercase">Promo</Badge>}
                                </div>
                                <div className="text-[10px] text-neutral-500 font-mono tracking-tighter uppercase font-bold">${item.price.toFixed(2)}</div>
                              </div>
                              
                              <div className="hidden md:flex items-center gap-6 mr-8">
                                <div className="text-center">
                                  <div className="text-[9px] font-black text-neutral-400 uppercase tracking-widest mb-0.5">Stock</div>
                                  <div className={`font-mono font-bold text-xs ${isLowStock ? 'text-red-600' : 'text-neutral-900'}`}>{item.stock ?? '∞'}</div>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="w-8 h-8 text-neutral-400 hover:text-neutral-900"
                                onClick={() => handleEditItem(item)}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="w-8 h-8 text-neutral-400 hover:text-red-600"
                                onClick={() => deleteMenuItem(item.id)}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </Card>
                        </div>
                      );
                    })}
                    {filteredMenuItems.filter(i => i.categoryId === cat.id).length === 0 && (
                      <div className="text-center py-6 border-2 border-dashed border-neutral-100 rounded-3xl text-[10px] font-black text-neutral-400 uppercase">
                        No items found in this category
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {showCategoryModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6 overflow-y-auto">
                <Card className="w-full max-w-md p-8 relative">
                  <button 
                    onClick={closeModal}
                    className="absolute top-4 right-4 p-2 hover:bg-neutral-100 rounded-full text-neutral-400"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  
                  <div className="mb-8">
                    <p className="text-[10px] font-black text-indigo-600 uppercase tracking-widest mb-1">Menu Taxonomy</p>
                    <h2 className="text-3xl font-black uppercase tracking-tight text-neutral-900 leading-none">
                      {editingCategory ? 'Edit Category' : 'Create Category'}
                    </h2>
                  </div>

                  <form onSubmit={saveCategory} className="space-y-6">
                    <div className="space-y-1">
                      <label className="text-xs font-bold uppercase text-neutral-400">Category Name</label>
                      <input 
                        name="name" 
                        required 
                        defaultValue={editingCategory?.name}
                        placeholder="e.g. Signature Mains"
                        className="w-full px-4 py-3 rounded-2xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 focus:outline-none font-bold" 
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold uppercase text-neutral-400">Display Order (Index)</label>
                      <input 
                        name="index" 
                        type="number"
                        required 
                        defaultValue={editingCategory?.index || categories.length + 1}
                        className="w-full px-4 py-3 rounded-2xl border border-neutral-200 focus:ring-2 focus:ring-indigo-500 focus:outline-none font-bold" 
                      />
                      <p className="text-[10px] text-neutral-400 italic">Lower numbers appear first in the menu list.</p>
                    </div>

                    <div className="flex gap-4 pt-6">
                      <Button variant="outline" className="flex-1" onClick={closeModal} type="button">Cancel</Button>
                      <Button type="submit" className="flex-1 shadow-lg shadow-indigo-100">
                        {editingCategory ? 'Update Category' : 'Save Category'}
                      </Button>
                    </div>
                  </form>
                </Card>
              </div>
            )}

            {showMenuModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6">
                <Card className="w-full max-w-md p-8 relative">
                  <h2 className="text-2xl font-black mb-6 uppercase tracking-tight">
                    {editingItem ? 'Edit Menu Item' : 'Add Menu Item'}
                  </h2>
                  <form onSubmit={saveMenuItem} className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold uppercase text-neutral-400">Item Name</label>
                      <input 
                        name="name" 
                        required 
                        defaultValue={editingItem?.name}
                        className="w-full p-3 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-indigo-500" 
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-neutral-400">Price ($)</label>
                        <input 
                          name="price" 
                          type="number" 
                          step="0.01" 
                          required 
                          defaultValue={editingItem?.price}
                          className="w-full p-3 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-indigo-500" 
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-neutral-400">Category</label>
                        <select 
                          name="category" 
                          defaultValue={editingItem?.categoryId}
                          className="w-full p-3 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          {categories.map(cat => (
                            <option key={cat.id} value={cat.id}>{cat.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-neutral-400">Current Stock</label>
                        <input 
                          name="stock" 
                          type="number" 
                          required 
                          defaultValue={editingItem?.stock ?? 0}
                          className="w-full p-3 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-indigo-500" 
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-neutral-400">Min Stock Alert</label>
                        <input 
                          name="minStock" 
                          type="number" 
                          required 
                          defaultValue={editingItem?.minStock ?? 10}
                          className="w-full p-3 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-indigo-500" 
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 bg-indigo-50 rounded-xl border border-indigo-100">
                      <input 
                        name="isPromo" 
                        type="checkbox" 
                        id="isPromo"
                        defaultChecked={editingItem?.isPromo}
                        className="w-5 h-5 rounded border-neutral-300 text-indigo-600 focus:ring-indigo-500" 
                      />
                      <label htmlFor="isPromo" className="text-sm font-bold text-indigo-700">
                        Mark as "Hottest Dish" (Splash Promo)
                      </label>
                    </div>

                    <div className="space-y-4 pt-4 border-t border-neutral-100">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-black uppercase text-neutral-400">Addons & Customizations</label>
                        <button 
                          type="button" 
                          onClick={addOption}
                          className="text-[10px] font-black text-indigo-600 uppercase hover:underline"
                        >
                          + Add Option
                        </button>
                      </div>
                      
                      <div className="space-y-3 max-h-68 overflow-y-auto no-scrollbar pb-2 px-1">
                        {editingItemOptions.map((opt) => (
                          <div key={opt.id} className="space-y-2 bg-neutral-50 p-3 rounded-2xl border border-neutral-100">
                            <div className="flex gap-2 items-center">
                              <input 
                                type="text" 
                                placeholder="Group (e.g. Size, Spice)" 
                                value={opt.groupName || ''}
                                onChange={(e) => updateOption(opt.id, 'groupName', e.target.value)}
                                className="w-1/3 text-[10px] font-black uppercase p-2 bg-white rounded-lg border border-neutral-200 outline-none"
                              />
                              <input 
                                type="text" 
                                placeholder="Choice Name (e.g. Large)" 
                                value={opt.name}
                                onChange={(e) => updateOption(opt.id, 'name', e.target.value)}
                                className="flex-1 text-xs font-bold p-2 bg-white rounded-lg border border-neutral-200 outline-none"
                              />
                              <div className="relative w-16">
                                <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400">$</span>
                                <input 
                                  type="number" 
                                  step="0.50"
                                  placeholder="0"
                                  value={opt.price === 0 ? '' : opt.price}
                                  onChange={(e) => updateOption(opt.id, 'price', parseFloat(e.target.value) || 0)}
                                  className="w-full text-xs font-bold p-2 pl-3 bg-white rounded-lg border border-neutral-200 outline-none text-right"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => removeOption(opt.id)}
                                className="p-1.5 text-neutral-400 hover:text-red-500"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                            <div className="flex items-center gap-4 px-1">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => updateOption(opt.id, 'isDefault', !opt.isDefault)}
                                  className={`w-4 h-4 rounded flex items-center justify-center border transition-all ${opt.isDefault ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-neutral-300 text-transparent'}`}
                                >
                                  <Check className="w-2.5 h-2.5" />
                                </button>
                                <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Default</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => updateOption(opt.id, 'isMultiSelect', !opt.isMultiSelect)}
                                  className={`w-4 h-4 rounded flex items-center justify-center border transition-all ${opt.isMultiSelect ? 'bg-orange-500 border-orange-500 text-white' : 'bg-white border-neutral-300 text-transparent'}`}
                                >
                                  <Check className="w-2.5 h-2.5" />
                                </button>
                                <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Multiple Choice</span>
                              </div>
                            </div>
                          </div>
                        ))}
                        {editingItemOptions.length === 0 && (
                          <div className="text-center py-4 border-2 border-dashed border-neutral-100 rounded-2xl text-[10px] text-neutral-400 uppercase font-black">
                            No Item Options
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold uppercase text-neutral-400">Description</label>
                      <textarea 
                        name="description" 
                        rows={3} 
                        defaultValue={editingItem?.description}
                        className="w-full p-3 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-indigo-500" 
                      />
                    </div>
                    <div className="flex gap-4 pt-4">
                      <Button variant="outline" className="flex-1" type="button" onClick={closeModal}>Cancel</Button>
                      <Button type="submit" className="flex-1">
                        {editingItem ? 'Save Changes' : 'Create Item'}
                      </Button>
                    </div>
                  </form>
                </Card>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function AdminNavItem({ icon: Icon, label, active, onClick }: any) {
  return (
    <button 
      onClick={onClick}
      className={`w-full flex items-center justify-between p-3 rounded-xl transition-all group ${active ? 'bg-indigo-50 text-indigo-700' : 'hover:bg-neutral-50 text-neutral-600'}`}
    >
      <div className="flex items-center gap-3">
        <Icon className={`w-5 h-5 ${active ? 'text-indigo-600' : 'text-neutral-400 group-hover:text-neutral-600'}`} />
        <span className="font-bold text-sm tracking-tight">{label}</span>
      </div>
      <ChevronRight className={`w-4 h-4 opacity-0 transition-all ${active ? 'opacity-100' : 'group-hover:opacity-40'}`} />
    </button>
  );
}

function StaffRow({ name, role, pin }: any) {
  return (
    <tr className="hover:bg-neutral-50 transition-colors">
      <td className="px-6 py-4 font-bold text-neutral-900">{name}</td>
      <td className="px-6 py-4">
        <Badge variant={role === 'ADMIN' ? 'indigo' : role === 'CASHIER' ? 'success' : 'neutral'}>{role}</Badge>
      </td>
      <td className="px-6 py-4 font-mono text-sm opacity-40">{pin}</td>
      <td className="px-6 py-4 text-right">
        <button className="text-indigo-600 font-bold text-xs hover:underline uppercase tracking-widest">Edit</button>
      </td>
    </tr>
  );
}

function Toggle({ active, onClick }: { active: boolean, onClick?: () => void }) {
  return (
    <div 
      onClick={onClick}
      className={`w-12 h-6 rounded-full p-1 transition-all cursor-pointer ${active ? 'bg-indigo-600' : 'bg-neutral-300'}`}
    >
      <div className={`w-4 h-4 bg-white rounded-full transition-all ${active ? 'translate-x-6' : 'translate-x-0'}`} />
    </div>
  );
}
