import { useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';

import { api, tokens } from './api/client';
import type { Stats, User } from './api/types';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import DriversPage from './pages/DriversPage';
import TripsPage from './pages/TripsPage';
import TariffsPage from './pages/TariffsPage';
import UsersPage from './pages/UsersPage';
import FinancePage from './pages/FinancePage';
import PromoPage from './pages/PromoPage';
import DocumentsPage from './pages/DocumentsPage';
import AgreementsPage from './pages/AgreementsPage';
import VehiclesPage from './pages/VehiclesPage';
import ComplaintsPage from './pages/ComplaintsPage';
import ContentPage from './pages/ContentPage';
import WebsitePage from './pages/WebsitePage';
import NotificationsPage from './pages/NotificationsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import { APP_NAME } from './brand';

type Session = { status: 'loading' } | { status: 'out' } | { status: 'in'; user: User };

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });

  useEffect(() => {
    if (!tokens.access) {
      setSession({ status: 'out' });
      return;
    }
    api
      .get<User>('/users/me')
      .then((user) => {
        // Зөвхөн админ эрхтэй хэрэглэгч оруулна
        if (user.role !== 'ADMIN') {
          tokens.clear();
          setSession({ status: 'out' });
        } else {
          setSession({ status: 'in', user });
        }
      })
      .catch(() => {
        tokens.clear();
        setSession({ status: 'out' });
      });
  }, []);

  const signOut = () => {
    tokens.clear();
    setSession({ status: 'out' });
  };

  if (session.status === 'loading') return <div className="state">Ачаалж байна...</div>;
  if (session.status === 'out') {
    return <LoginPage onSignedIn={(user) => setSession({ status: 'in', user })} />;
  }

  return (
    <BrowserRouter>
      <div className="layout">
        <Sidebar user={session.user} onSignOut={signOut} />

        <main className="main">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/drivers" element={<DriversPage />} />
            <Route path="/trips" element={<TripsPage />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/agreements" element={<AgreementsPage />} />
            <Route path="/finance" element={<FinancePage />} />
            <Route path="/promo" element={<PromoPage />} />
            <Route path="/tariffs" element={<TariffsPage />} />
            <Route path="/vehicles" element={<VehiclesPage />} />
            <Route path="/complaints" element={<ComplaintsPage />} />
            <Route path="/content" element={<ContentPage />} />
            <Route path="/website" element={<WebsitePage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

/** Хажуугийн цэс — хүлээгдэж буй ажлын тоог минут тутам шинэчилж харуулна */
function Sidebar({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => api.get<Stats>('/admin/stats').then((s) => alive && setStats(s)).catch(() => {});
    void load();
    const id = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const count = (n?: number) => (n ? <span className="nav-count">{n}</span> : null);

  return (
    <aside className="sidebar">
      <div className="logo"><img src="/logo.png" alt="" />{APP_NAME}</div>
      <nav>
        <NavLink to="/" end>Хяналтын самбар {count(stats?.activeTrips)}</NavLink>
        <NavLink to="/drivers">Жолооч {count(stats?.pendingDrivers)}</NavLink>
        <NavLink to="/vehicles">Тээврийн хэрэгсэл</NavLink>
        <NavLink to="/trips">Аялал</NavLink>
        <NavLink to="/users">Хэрэглэгч</NavLink>
        <NavLink to="/complaints">Гомдол {count(stats?.openComplaints)}</NavLink>
        <NavLink to="/documents">Баримт бичиг {count(stats?.pendingDocuments)}</NavLink>
        <NavLink to="/agreements">Гэрээ</NavLink>
        <NavLink to="/finance">Санхүү {count(stats?.pendingQpay)}</NavLink>
        <NavLink to="/promo">Урамшуулал</NavLink>
        <NavLink to="/tariffs">Тариф</NavLink>
        <NavLink to="/analytics">Тайлан</NavLink>
        <NavLink to="/notifications">Мэдэгдэл</NavLink>
        <NavLink to="/content">Контент</NavLink>
        <NavLink to="/website">Вэбсайт {count((stats?.newLeads ?? 0) + (stats?.newBookings ?? 0))}</NavLink>
      </nav>
      <div>
        <div className="muted" style={{ padding: '0 12px 8px' }}>
          {user.name ?? user.username ?? user.phone}
        </div>
        <button style={{ width: '100%' }} onClick={onSignOut}>Гарах</button>
      </div>
    </aside>
  );
}
