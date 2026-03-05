import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import {
  CurrencyDollarIcon,
  DocumentTextIcon,
  ShoppingBagIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { format, subDays } from 'date-fns';

const Dashboard = () => {
  const { token, isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    todaySales: 0,
    todayInvoices: 0,
    lowStock: 0,
    totalProducts: 0,
  });
  const [salesData, setSalesData] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [paymentMethodData, setPaymentMethodData] = useState([]);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const headers = { Authorization: `Bearer ${token}` };

      // Fetch daily summary
      const summaryRes = await axios.get(
        `${import.meta.env.VITE_API_URL}/invoices/daily-summary`,
        { headers }
      );

      // Fetch low stock products
      const lowStockRes = await axios.get(
        `${import.meta.env.VITE_API_URL}/products/low-stock`,
        { headers }
      );

      // Fetch total products
      const productsRes = await axios.get(
        `${import.meta.env.VITE_API_URL}/products?limit=1`,
        { headers }
      );

      // Generate last 7 days sales data
      const last7Days = [];
      for (let i = 6; i >= 0; i--) {
        last7Days.push({
          date: format(subDays(new Date(), i), 'MMM dd'),
          sales: Math.floor(Math.random() * 1000) + 500, // This would come from real API
        });
      }
      setSalesData(last7Days);

      // Mock top products
      setTopProducts([
        { name: 'Product A', sales: 120, revenue: 2400 },
        { name: 'Product B', sales: 98, revenue: 1960 },
        { name: 'Product C', sales: 86, revenue: 1720 },
        { name: 'Product D', sales: 72, revenue: 1440 },
        { name: 'Product E', sales: 65, revenue: 1300 },
      ]);

      // Payment methods distribution
      setPaymentMethodData([
        { name: 'Cash', value: summaryRes.data.cashSales || 0 },
        { name: 'Card', value: summaryRes.data.cardSales || 0 },
      ]);

      setSummary({
        todaySales: summaryRes.data.totalSales || 0,
        todayInvoices: summaryRes.data.totalInvoices || 0,
        lowStock: lowStockRes.data.length,
        totalProducts: productsRes.data.total || 0,
      });
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444'];

  const StatCard = ({ title, value, icon: Icon, color }) => (
    <div className="card">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500 dark:text-gray-400">{title}</p>
          <p className="text-2xl font-semibold mt-1 dark:text-white">
            {typeof value === 'number' && title.includes('Sales') 
              ? `$${value.toFixed(2)}` 
              : value}
          </p>
        </div>
        <div className={`p-3 rounded-full bg-${color}-100 dark:bg-${color}-900`}>
          <Icon className={`w-6 h-6 text-${color}-600 dark:text-${color}-300`} />
        </div>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">Dashboard</h1>
      
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Today's Sales"
          value={summary.todaySales}
          icon={CurrencyDollarIcon}
          color="green"
        />
        <StatCard
          title="Today's Invoices"
          value={summary.todayInvoices}
          icon={DocumentTextIcon}
          color="blue"
        />
        <StatCard
          title="Total Products"
          value={summary.totalProducts}
          icon={ShoppingBagIcon}
          color="purple"
        />
        <StatCard
          title="Low Stock Items"
          value={summary.lowStock}
          icon={ExclamationTriangleIcon}
          color="red"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sales Trend */}
        <div className="card">
          <h3 className="text-lg font-semibold mb-4 dark:text-white">Sales Trend (Last 7 Days)</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={salesData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="sales" stroke="#3b82f6" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Payment Methods */}
        <div className="card">
          <h3 className="text-lg font-semibold mb-4 dark:text-white">Payment Methods</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={paymentMethodData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
              >
                {paymentMethodData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top Products */}
      {isAdmin && (
        <div className="card">
          <h3 className="text-lg font-semibold mb-4 dark:text-white">Top Selling Products</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead>
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-400">
                    Product
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-400">
                    Units Sold
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-400">
                    Revenue
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {topProducts.map((product, index) => (
                  <tr key={index}>
                    <td className="px-6 py-4 whitespace-nowrap dark:text-white">
                      {product.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap dark:text-white">
                      {product.sales}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap dark:text-white">
                      ${product.revenue}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;