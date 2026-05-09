import { MenuItem, Category } from '../types';

export const MOCK_CATEGORIES: Category[] = [
  { id: 'cat1', name: 'Main Dishes', index: 0 },
  { id: 'cat2', name: 'Drinks', index: 1 },
  { id: 'cat3', name: 'Desserts', index: 2 },
];

export const PROMO_ITEM: MenuItem = {
  id: 'promo1',
  name: 'Banana Leaf Promo Set',
  price: 25.90,
  categoryId: 'cat1',
  description: 'Limited Time: Authentic Banana Leaf Meal with Choice of Curries and Traditional Sides.',
  isAvailable: true,
  isPromo: true,
  imageUrl: 'https://images.unsplash.com/photo-1626777553732-48993abc82b9?auto=format&fit=crop&q=80&w=600',
  options: [
    { id: 'opt1', name: 'Vegetable Medley', price: 0, isDefault: true },
    { id: 'opt2', name: 'Bitter Gourd Crisps', price: 0, isDefault: true },
    { id: 'opt3', name: 'Chettinad Curry', price: 0, isDefault: true },
    { id: 'opt4', name: 'Crunchy Papadam', price: 0, isDefault: true },
    { id: 'opt5', name: 'Chicken Varval (Alacarte)', price: 8.50, isDefault: false },
    { id: 'opt6', name: 'Fish Fry (Alacarte)', price: 10.00, isDefault: false },
  ]
};

export const MOCK_ITEMS: MenuItem[] = [
  PROMO_ITEM,
  { id: '1', name: 'Nasi Lemak Special', price: 15.90, categoryId: 'cat1', description: 'Fragrant coconut rice served with fried chicken, sambal, and egg.', isAvailable: true, imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0?auto=format&fit=crop&q=80&w=400' },
  { id: '2', name: 'Teh Tarik', price: 3.50, categoryId: 'cat2', description: 'Classic pulled milk tea.', isAvailable: true },
  { id: '3', name: 'Char Kway Teow', price: 12.00, categoryId: 'cat1', description: 'Wok-fried flat noodles with prawns and cockles.', isAvailable: true },
  { id: '4', name: 'Ice Kacang', price: 6.50, categoryId: 'cat3', description: 'Shaved ice with colorful syrups and toppings.', isAvailable: true },
];
