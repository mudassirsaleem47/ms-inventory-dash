import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import AppLayout from './components/AppLayout.jsx';
import { Loading } from './components/forms.jsx';
import Login from './pages/Login.jsx';
import Overview from './pages/Overview.jsx';
import Orders from './pages/Orders.jsx';
import NewOrder from './pages/NewOrder.jsx';
import Customers from './pages/Customers.jsx';
import Inventory from './pages/Inventory.jsx';
import ProductTypes from './pages/ProductTypes.jsx';
import ProductEditor from './pages/ProductEditor.jsx';
import Payments from './pages/Payments.jsx';
import Expenses from './pages/Expenses.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';
import Help from './pages/Help.jsx';
import Calculators from './pages/Calculators.jsx';
import Rates from './pages/Rates.jsx';
import Activity from './pages/Activity.jsx';

const Splash = () => <div className="grid min-h-screen place-items-center"><Loading label="Opening MS Printers" /></div>;

// Only signed-in users; `roles` limits a page to some roles
function Protected({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  return user ? <Navigate to="/dashboard" replace /> : children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route element={<Protected><AppLayout /></Protected>}>
        <Route path="/dashboard" element={<Overview />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/orders/new" element={<NewOrder />} />
        <Route path="/orders/:id/edit" element={<NewOrder />} />
        <Route path="/calculators" element={<Calculators />} />
        <Route path="/rates" element={<Protected roles={['owner', 'manager']}><Rates /></Protected>} />
        <Route path="/activity" element={<Protected roles={['owner']}><Activity /></Protected>} />
        <Route path="/customers" element={<Customers />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/products" element={<ProductTypes />} />
        <Route path="/products/new" element={<Protected roles={['owner', 'manager']}><ProductEditor /></Protected>} />
        <Route path="/products/:id" element={<Protected roles={['owner', 'manager']}><ProductEditor /></Protected>} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/expenses" element={<Protected roles={['owner', 'manager']}><Expenses /></Protected>} />
        <Route path="/reports" element={<Protected roles={['owner', 'manager']}><Reports /></Protected>} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/help" element={<Help />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
