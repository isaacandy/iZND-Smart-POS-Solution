export type UserRole = 'WAITER' | 'CASHIER' | 'KITCHEN' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  role: UserRole;
  status: 'active' | 'inactive';
}

export type TableStatus = 'AVAILABLE' | 'OCCUPIED' | 'ORDERING' | 'WAITING_FOR_FOOD' | 'PAID_PENDING_CLEARING' | 'NEEDS_ATTENTION';

export interface Table {
  id: string;
  number: string;
  status: TableStatus;
  capacity: number;
  currentOrderId?: string;
  lastAttentionRequest?: string;
}

export interface MenuOption {
  id: string;
  name: string;
  price: number;
  isDefault?: boolean;
  groupName?: string;
  isMultiSelect?: boolean;
}

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  categoryId: string;
  description: string;
  imageUrl?: string;
  isAvailable: boolean;
  options?: MenuOption[];
  isPromo?: boolean;
  stock?: number;
  minStock?: number;
}

export interface Category {
  id: string;
  name: string;
  index: number;
}

export type OrderItemStatus = 'SENT' | 'PREPARING' | 'READY' | 'SERVED' | 'VOIDED';

export interface OrderItem {
  itemId: string;
  name: string;
  quantity: number;
  price: number;
  notes?: string;
  status: OrderItemStatus;
  selectedOptions?: string[];
}

export type OrderStatus = 'OPEN' | 'PAID' | 'CANCELLED';

export interface Order {
  id: string;
  tableId: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  createdAt: string | any;
  updatedAt?: string | any;
  source: 'QR' | 'WAITER' | 'CASHIER';
}

export type NotificationType = 'HELP_REQUEST' | 'CASH_PAYMENT' | 'RECEIPT_REQUEST' | 'NEW_ORDER';

export interface StaffNotification {
  id: string;
  type: NotificationType;
  tableId: string;
  tableName: string;
  message: string;
  status: 'UNREAD' | 'READ' | 'RESOLVED';
  createdAt: string | any;
}

export interface PrintJob {
  id: string;
  orderId?: string;
  type: 'KITCHEN_SLIP' | 'RECEIPT';
  content: any;
  status: 'PENDING' | 'PRINTING' | 'COMPLETED' | 'FAILED';
  createdAt: string;
}

export interface PrinterConfig {
  name: string;
  host: string;
  connectionType: 'LAN' | 'USB' | 'BT';
  paperSize: '58mm' | '80mm';
  printSpeed: 'FAST' | 'NORMAL' | 'SLOW';
  isActive: boolean;
}

export interface PrinterSettings {
  primaryPrinter: PrinterConfig;
  secondaryPrinter: PrinterConfig;
}
