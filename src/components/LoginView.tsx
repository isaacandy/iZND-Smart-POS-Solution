import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Lock, User, ChevronRight } from 'lucide-react';
import { Button, Card } from './ui/Common';

export function LoginView() {
  const [pin, setPin] = useState('');
  const navigate = useNavigate();

  const handleNumClick = (n: string) => {
    if (pin.length < 4) setPin(pin + n);
  };

  const handleLogin = () => {
    // In real app, verify against Firebase user profile
    if (pin === '1234') navigate('/cashier');
    else if (pin === '0000') navigate('/waiter');
    else alert('Invalid PIN. Hint: 1234 for Cashier, 0000 for Waiter');
  };

  return (
    <div className="min-h-screen bg-[#141414] flex flex-col items-center justify-center p-6 text-[#E4E3E0]">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-sm w-full space-y-10"
      >
        <div className="text-center space-y-2">
          <div className="w-16 h-16 bg-indigo-600 rounded-2xl mx-auto flex items-center justify-center mb-6 shadow-xl shadow-indigo-600/20">
            <Lock className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-black tracking-tighter uppercase">SECURE ENTRY</h1>
          <p className="text-neutral-500 font-mono text-xs uppercase tracking-widest">Floor Personnel Only</p>
        </div>

        <div className="space-y-8">
          {/* PIN Display */}
          <div className="flex justify-center gap-4">
            {[0, 1, 2, 3].map(i => (
              <div 
                key={i} 
                className={`w-4 h-4 rounded-full border-2 transition-all duration-300 ${pin.length > i ? 'bg-indigo-500 border-indigo-500 scale-125' : 'border-neutral-700'}`} 
              />
            ))}
          </div>

          {/* NumPad */}
          <div className="grid grid-cols-3 gap-4">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'GO'].map((btn) => (
              <button
                key={btn}
                onClick={() => {
                  if (btn === 'CLR') setPin('');
                  else if (btn === 'GO') handleLogin();
                  else handleNumClick(btn);
                }}
                className={`h-16 rounded-2xl flex items-center justify-center text-xl font-bold transition-all ${
                  btn === 'GO' ? 'bg-indigo-600 text-white' : 
                  btn === 'CLR' ? 'bg-neutral-800 text-red-400' : 
                  'bg-neutral-800 hover:bg-neutral-700'
                }`}
              >
                {btn}
              </button>
            ))}
          </div>
        </div>

        <div className="text-center">
          <button 
            onClick={() => navigate('/')}
            className="text-neutral-600 hover:text-neutral-400 text-xs font-bold uppercase tracking-widest transition-all"
          >
            ← BACK TO ROLE SELECT
          </button>
        </div>
      </motion.div>
    </div>
  );
}
