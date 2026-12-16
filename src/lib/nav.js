// App pages, shared by the sidebar and the command palette. `roles` limits who sees a page.
import {
  BarChart3, Boxes, History, Calculator, CircleHelp, HandCoins, LayoutDashboard, Package, Plus, Receipt, Settings, ShoppingCart, Tags, Users,
} from 'lucide-react';

export const NAV = [
  { section: 'Shop', items: [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Overview' },
    { to: '/orders/new', icon: Plus, label: 'New order' },
    { to: '/orders', icon: ShoppingCart, label: 'Orders' },
    { to: '/calculators', icon: Calculator, label: 'Calculators' },
    { to: '/rates', icon: Tags, label: 'Rates', roles: ['owner', 'manager'] },
    { to: '/customers', icon: Users, label: 'Customers' },
    { to: '/inventory', icon: Boxes, label: 'Inventory' },
    { to: '/products', icon: Package, label: 'Products' },
  ] },
  { section: 'Money', items: [
    { to: '/payments', icon: HandCoins, label: 'Payments' },
    { to: '/expenses', icon: Receipt, label: 'Expenses', roles: ['owner', 'manager'] },
    { to: '/reports', icon: BarChart3, label: 'Reports', roles: ['owner', 'manager'] },
  ] },
  { section: 'Account', items: [
    { to: '/activity', icon: History, label: 'Activity', roles: ['owner'] },
    { to: '/settings', icon: Settings, label: 'Settings' },
    { to: '/help', icon: CircleHelp, label: 'Help' },
  ] },
];

export const navFor = (role) =>
  NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.roles || i.roles.includes(role)) })).filter((g) => g.items.length);

export const pagesFor = (role) => navFor(role).flatMap((g) => g.items);
