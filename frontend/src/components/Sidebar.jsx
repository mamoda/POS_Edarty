import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  HomeIcon,
  ShoppingBagIcon,
  ShoppingCartIcon,
  DocumentTextIcon,
  ChartBarIcon,
  Cog6ToothIcon,
} from '@heroicons/react/24/outline';

const Sidebar = () => {
  const { isAdmin } = useAuth();

  const menuItems = [
    { path: '/dashboard', name: 'Dashboard', icon: HomeIcon },
    { path: '/pos', name: 'Point of Sale', icon: ShoppingCartIcon },
    { path: '/products', name: 'Products', icon: ShoppingBagIcon },
    { path: '/invoices', name: 'Invoices', icon: DocumentTextIcon },
    ...(isAdmin ? [{ path: '/reports', name: 'Reports', icon: ChartBarIcon }] : []),
    { path: '/settings', name: 'Settings', icon: Cog6ToothIcon },
  ];

  return (
    <aside className="w-64 bg-white dark:bg-gray-800 shadow-lg">
      <div className="h-full flex flex-col">
        <div className="h-16 flex items-center justify-center border-b dark:border-gray-700">
          <h1 className="text-2xl font-bold text-primary-600">POS System</h1>
        </div>
        <nav className="flex-1 px-4 py-4 space-y-2">
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors duration-200 ${
                  isActive
                    ? 'bg-primary-50 text-primary-600 dark:bg-primary-900 dark:text-primary-200'
                    : 'text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-700'
                }`
              }
            >
              <item.icon className="w-5 h-5 mr-3" />
              {item.name}
            </NavLink>
          ))}
        </nav>
      </div>
    </aside>
  );
};

export default Sidebar;