import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import {
  LayoutDashboard, Users, Building2, BookOpen, Layers,
  CalendarDays, Receipt, BarChart3, LogOut, ClipboardList, Award
} from 'lucide-react';

const nav = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/clients', label: 'Clients', icon: Building2 },
  { to: '/admin/employees', label: 'Employees', icon: Users },
  { to: '/admin/standards', label: 'Standards', icon: BookOpen },
  { to: '/admin/stages', label: 'Stages', icon: Layers },
  { to: '/admin/scheduler', label: 'Scheduler', icon: CalendarDays },
  { to: '/admin/expenses', label: 'Expenses', icon: Receipt },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/certificates', label: 'Certificates', icon: Award },
];

export default function AdminLayout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => { logout(); navigate('/login'); };

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="flex w-14 shrink-0 flex-col bg-primary-900 text-white md:w-64">
        <div className="border-b border-primary-700 px-4 py-6 md:px-6">
          <h1 className="text-xl font-bold">
            <span aria-hidden="true" className="md:hidden">T</span>
            <span className="sr-only md:not-sr-only">Tresbon</span>
          </h1>
          <p className="mt-1 hidden truncate text-xs text-primary-300 md:block">{user?.companyId?.name}</p>
        </div>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2 md:p-4">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to} to={to} end={end} title={label}
              className={({ isActive }) =>
                `flex items-center justify-center gap-3 rounded-lg px-2 py-2 text-sm transition-colors md:justify-start md:px-3 ${
                  isActive ? 'bg-primary-600 text-white' : 'text-primary-200 hover:bg-primary-800'
                }`
              }
            >
              <Icon size={18} className="shrink-0" />
              <span className="sr-only md:not-sr-only">{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-primary-700 p-2 md:p-4">
          <div className="mb-2 hidden text-sm text-primary-300 md:block">{user?.name}</div>
          <button onClick={handleLogout} title="Logout"
            className="flex w-full items-center justify-center gap-2 py-2 text-sm text-primary-300 transition-colors hover:text-white md:justify-start md:py-0">
            <LogOut size={16} />
            <span className="sr-only md:not-sr-only">Logout</span>
          </button>
        </div>
      </aside>
      {/* Main */}
      <main className="min-w-0 flex-1 overflow-auto">
        <div className="p-4 lg:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
