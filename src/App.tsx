import { useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';

import { api, tokens } from './api/client';
import type { User } from './api/types';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import DriversPage from './pages/DriversPage';
import TripsPage from './pages/TripsPage';
import TariffsPage from './pages/TariffsPage';
import UsersPage from './pages/UsersPage';
import FinancePage from './pages/FinancePage';
import PromoPage from './pages/PromoPage';
import DocumentsPage from './pages/DocumentsPage';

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
        <aside className="sidebar">
          <div className="logo">🚕 mtaxi</div>
          <nav>
            <NavLink to="/" end>Хяналтын самбар</NavLink>
            <NavLink to="/drivers">Жолооч</NavLink>
            <NavLink to="/trips">Аялал</NavLink>
            <NavLink to="/users">Хэрэглэгч</NavLink>
            <NavLink to="/documents">Баримт бичиг</NavLink>
            <NavLink to="/finance">Санхүү</NavLink>
            <NavLink to="/promo">Урамшуулал</NavLink>
            <NavLink to="/tariffs">Тариф</NavLink>
          </nav>
          <div>
            <div className="muted" style={{ padding: '0 12px 8px' }}>
              {session.user.name ?? session.user.phone}
            </div>
            <button style={{ width: '100%' }} onClick={signOut}>Гарах</button>
          </div>
        </aside>

        <main className="main">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/drivers" element={<DriversPage />} />
            <Route path="/trips" element={<TripsPage />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/finance" element={<FinancePage />} />
            <Route path="/promo" element={<PromoPage />} />
            <Route path="/tariffs" element={<TariffsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
