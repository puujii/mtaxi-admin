import { Fragment, useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';

import { api, tokens } from './api/client';
import type { AdminMe, Stats, User } from './api/types';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import DriversPage from './pages/DriversPage';
import TripsPage from './pages/TripsPage';
import TariffsPage from './pages/TariffsPage';
import UsersPage from './pages/UsersPage';
import FinancePage from './pages/FinancePage';
import PromoPage from './pages/PromoPage';
import QuestsPage from './pages/QuestsPage';
import DocumentsPage from './pages/DocumentsPage';
import AgreementsPage from './pages/AgreementsPage';
import VehiclesPage from './pages/VehiclesPage';
import ComplaintsPage from './pages/ComplaintsPage';
import ContentPage from './pages/ContentPage';
import WebsitePage from './pages/WebsitePage';
import NotificationsPage from './pages/NotificationsPage';
import ReportsPage from './pages/ReportsPage';
import AdminsPage from './pages/AdminsPage';
import AuditPage from './pages/AuditPage';
import AppVersionsPage from './pages/AppVersionsPage';
import { ConfirmHost } from './components/confirm';
import { APP_NAME } from './brand';
import { NAV, type PermKey, hasPerm } from './permissions';

type Session = { status: 'loading' } | { status: 'out' } | { status: 'in'; user: User; me: AdminMe };

/** Нэвтэрсэн админы эрхийг татна — цэс, маршрут, үйлдэл үүнээс шалтгаална */
const loadMe = () => api.get<AdminMe>('/admin/me');

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });

  useEffect(() => {
    if (!tokens.access) {
      setSession({ status: 'out' });
      return;
    }
    api
      .get<User>('/users/me')
      .then(async (user) => {
        // Зөвхөн админ эрхтэй хэрэглэгч оруулна
        if (user.role !== 'ADMIN') {
          tokens.clear();
          setSession({ status: 'out' });
          return;
        }
        setSession({ status: 'in', user, me: await loadMe() });
      })
      .catch(() => {
        tokens.clear();
        setSession({ status: 'out' });
      });
  }, []);

  /** Эрх өөрчлөгдсөний дараа цэсийг шинэчилнэ */
  const refreshMe = () => {
    void loadMe()
      .then((me) => setSession((s) => (s.status === 'in' ? { ...s, me } : s)))
      .catch(() => {});
  };

  const signOut = () => {
    // Гарсныг үйлдлийн бүртгэлд тэмдэглүүлнэ — хүсэлт токентойгоо шууд явдаг тул хариуг хүлээхгүй
    void api.post('/admin/me/logout').catch(() => {});
    tokens.clear();
    setSession({ status: 'out' });
  };

  if (session.status === 'loading') return <div className="state">Ачаалж байна...</div>;
  if (session.status === 'out') {
    return <LoginPage onSignedIn={(user) => { void loadMe().then((me) => setSession({ status: 'in', user, me })); }} />;
  }

  return (
    <BrowserRouter>
      <ConfirmHost />
      <div className="layout">
        <Sidebar user={session.user} me={session.me} onSignOut={signOut} />

        <main className="main">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            {/* Эрхгүй хэсэг рүү шууд хаягаар орвол "Эрхгүй" гэж харагдана */}
            <Route path="/drivers" element={<Guard me={session.me} perm="drivers"><DriversPage /></Guard>} />
            <Route path="/trips" element={<Guard me={session.me} perm="trips"><TripsPage /></Guard>} />
            <Route path="/users" element={<Guard me={session.me} perm="users"><UsersPage /></Guard>} />
            <Route path="/documents" element={<Guard me={session.me} perm="documents"><DocumentsPage /></Guard>} />
            <Route path="/agreements" element={<Guard me={session.me} perm="agreements"><AgreementsPage /></Guard>} />
            <Route path="/finance" element={<Guard me={session.me} perm="finance"><FinancePage /></Guard>} />
            <Route path="/promo" element={<Guard me={session.me} perm="promo"><PromoPage /></Guard>} />
            <Route path="/quests" element={<Guard me={session.me} perm="promo"><QuestsPage /></Guard>} />
            <Route path="/tariffs" element={<Guard me={session.me} perm="tariffs"><TariffsPage /></Guard>} />
            <Route path="/vehicles" element={<Guard me={session.me} perm="vehicles"><VehiclesPage /></Guard>} />
            <Route path="/complaints" element={<Guard me={session.me} perm="complaints"><ComplaintsPage /></Guard>} />
            <Route path="/content" element={<Guard me={session.me} perm="content"><ContentPage /></Guard>} />
            <Route path="/website" element={<Guard me={session.me} perm="website"><WebsitePage /></Guard>} />
            <Route path="/notifications" element={<Guard me={session.me} perm="notifications"><NotificationsPage /></Guard>} />
            <Route path="/analytics" element={<Guard me={session.me} perm="analytics"><ReportsPage /></Guard>} />
            <Route path="/admins" element={<Guard me={session.me} perm="admins"><AdminsPage me={session.me} onMeChanged={refreshMe} /></Guard>} />
            <Route path="/audit" element={<Guard me={session.me} perm="admins"><AuditPage /></Guard>} />
            <Route path="/app-versions" element={<Guard me={session.me} perm="admins"><AppVersionsPage /></Guard>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

/** Эрхгүй хуудсыг хаана. Цэснээс нуусан ч шууд хаягаар орох оролдлогыг барина. */
function Guard({ me, perm, children }: { me: AdminMe; perm: PermKey; children: React.ReactNode }) {
  if (hasPerm(me.adminPerms, perm)) return <>{children}</>;
  return (
    <div className="page">
      <div className="state error">Энэ хэсэгт хандах эрхгүй байна. Шаардлагатай бол супер админаас эрх хүснэ үү.</div>
    </div>
  );
}

/** Хажуугийн цэс — хүлээгдэж буй ажлын тоог минут тутам шинэчилж харуулна */
function Sidebar({ user, me, onSignOut }: { user: User; me: AdminMe; onSignOut: () => void }) {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => api.get<Stats>('/admin/stats').then((s) => alive && setStats(s)).catch(() => {});
    void load();
    const id = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const count = (n?: number) => (n ? <span className="nav-count">{n}</span> : null);
  const visible = NAV.filter((n) => n.perm === null || hasPerm(me.adminPerms, n.perm));

  return (
    <aside className="sidebar">
      <div className="logo"><img src="/logo.png" alt="" />{APP_NAME}</div>
      <nav>
        {visible.map((n, i) => (
          <Fragment key={n.to}>
            {/* Бүлгийн гарчгийг зөвхөн тухайн бүлгийн эхний холбоосны өмнө */}
            {(i === 0 || visible[i - 1].group !== n.group) && <div className="nav-group">{n.group}</div>}
            <NavLink to={n.to} end={n.to === '/'}>
              {n.label}{' '}
              {n.count === 'site'
                ? count((stats?.newLeads ?? 0) + (stats?.newBookings ?? 0))
                : n.count
                  ? count(stats?.[n.count])
                  : null}
            </NavLink>
          </Fragment>
        ))}
      </nav>
      <div className="sidebar-foot">
        <div className="muted" style={{ padding: '0 12px 8px' }}>
          {user.name ?? user.username ?? user.phone}
          {me.isSuper && <div style={{ fontSize: 11 }}>Супер админ</div>}
        </div>
        <button style={{ width: '100%' }} onClick={onSignOut}>Гарах</button>
      </div>
    </aside>
  );
}
