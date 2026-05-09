import React from 'react';
import { motion } from 'motion/react';
import { LucideIcon } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  icon?: any;
  loading?: boolean;
  children?: React.ReactNode;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
}

export function Button({ 
  children, 
  variant = 'primary', 
  size = 'md', 
  icon: Icon, 
  loading, 
  className = '', 
  ...props 
}: ButtonProps) {
  const baseStyles = 'inline-flex items-center justify-center rounded-xl font-medium transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none';
  
  const variants = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm',
    secondary: 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100',
    outline: 'border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700',
    ghost: 'hover:bg-neutral-100 text-neutral-600',
    danger: 'bg-red-50 text-red-700 hover:bg-red-100',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2',
    lg: 'px-6 py-3 text-lg',
    icon: 'p-2',
  };

  return (
    <motion.button
      whileTap={{ scale: 0.98 }}
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading ? (
        <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
      ) : Icon && (
        <Icon className={`${children ? 'mr-2' : ''} w-4 h-4`} />
      )}
      {children}
    </motion.button>
  );
}

export function Card({ children, className = '', hover = false }: { children: React.ReactNode, className?: string, hover?: boolean }) {
  return (
    <div className={`bg-white rounded-2xl border border-neutral-200 shadow-sm transition-shadow ${hover ? 'hover:shadow-md' : ''} ${className}`}>
      {children}
    </div>
  );
}

export function Badge({ children, variant = 'neutral', className = '' }: { children: React.ReactNode, variant?: 'neutral' | 'success' | 'warning' | 'error' | 'indigo', className?: string }) {
  const variants = {
    neutral: 'bg-neutral-100 text-neutral-600',
    success: 'bg-emerald-100 text-emerald-700',
    warning: 'bg-amber-100 text-amber-700',
    error: 'bg-red-100 text-red-700',
    indigo: 'bg-indigo-100 text-indigo-700',
  };

  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${variants[variant]} ${className}`}>
      {children}
    </span>
  );
}
