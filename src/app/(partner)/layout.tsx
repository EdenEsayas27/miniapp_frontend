'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Sidebar from '@/components/layout/Sidebar';
import Topnav from '@/components/layout/Topnav';
import { PARTNER_NAV } from '@/lib/nav/partner.nav';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';
import ChangePasswordModal from '@/components/ui/ChangePasswordModal';
import ProfileModal from '@/components/ui/ProfileModal';
import { IdleWarningModal } from '@/components/ui/IdleWarningModal';
import { useIdleTimer } from '@/lib/useIdleTimer';

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, verifySession, logout, forcePasswordChange } = useAuthStore();
  const { dark, sidebarCollapsed, setDark, setSidebarCollapsed } = useThemeStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [verified, setVerified] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    (async () => {
      const serverUser = await verifySession();
      if (cancelled) return;
      if (!serverUser) {
        router.push('/login');
      } else if (serverUser.role === 'ADMIN') {
        router.push('/admin');
      } else {
        setVerified(true);
      }
    })();
    return () => { cancelled = true; };
  }, [mounted, verifySession, router]);

  const handleTimeout = useCallback(() => {
    logout();
    router.push('/login');
  }, [logout, router]);

  const { warnVisible, secondsRemaining, reset } = useIdleTimer(handleTimeout, verified);

  const handleStayLoggedIn = useCallback(() => {
    reset();
  }, [reset]);

  const forcedPasswordChange = forcePasswordChange || user?.mustChangePassword === true;

  useEffect(() => {
    if (verified && forcedPasswordChange) setPwdOpen(true);
  }, [verified, forcedPasswordChange]);

  if (!mounted || !verified || !user || user.role === 'ADMIN') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)]">
        <div className="flex flex-col items-center gap-3 text-[var(--text-3)]">
          <div className="w-8 h-8 border-2 border-[var(--red)]/30 border-t-[var(--red)] rounded-full animate-spin" />
          <span className="text-sm">Loading partner workspace...</span>
        </div>
      </div>
    );
  }

  const activeUser = {
    name: user.fullName || user.username,
    role: 'Partner Developer',
    initials: (user.fullName || user.username).substring(0, 2).toUpperCase(),
  };

  const breadcrumb =
    pathname === '/partner' ? 'My Mini-App'
    : pathname.startsWith('/partner/sandbox') ? 'API Sandbox'
    : pathname.startsWith('/partner/golive') ? 'Profile & Go-Live'
    : pathname.startsWith('/partner/transactions') ? 'Transactions & Logs'
    : 'Partner Portal';

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-[var(--bg)] text-[var(--text)] text-[14px]">
      {mobileOpen && (
        <div className="fixed inset-0 bg-black/40 z-[90] md:hidden backdrop-blur-sm"
          onClick={() => setMobileOpen(false)} />
      )}

      {/* Scoped Sidebar: NO app switcher dropdown, NO Bank Admin link */}
      <Sidebar
        nav={PARTNER_NAV}
        user={activeUser}
        brandName={user.miniAppName || 'Partner Portal'}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        collapsed={sidebarCollapsed}
        onCollapsedChange={setSidebarCollapsed}
      />

      <div
        className="flex-1 flex flex-col h-[100dvh] overflow-hidden transition-all duration-300 relative w-full md:pl-[var(--sidebar-w-offset)]"
        style={{ '--sidebar-w-offset': sidebarCollapsed ? 'var(--sidebar-w-collapsed)' : 'var(--sidebar-w)' } as React.CSSProperties}
      >
        <Topnav
          userInitials={activeUser.initials}
          userName={activeUser.name}
          userRole={activeUser.role}
          breadcrumb={breadcrumb}
          dark={dark}
          onDarkToggle={setDark}
          onMobileMenuClick={() => setMobileOpen(!mobileOpen)}
          onLogout={() => { logout(); router.push('/login'); }}
          onProfile={() => setProfileOpen(true)}
          onChangePassword={() => setPwdOpen(true)}
        />
        <main className="flex-1 min-h-0 overflow-y-auto [scrollbar-width:thin] p-2 sm:p-4 md:p-6 lg:p-8">
          <div className="w-full min-h-full animate-in">{children}</div>
        </main>
      </div>

      <ChangePasswordModal open={pwdOpen} onClose={() => setPwdOpen(false)} force={forcedPasswordChange} />
      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      {warnVisible && (
        <IdleWarningModal
          secondsRemaining={secondsRemaining}
          onStayLoggedIn={handleStayLoggedIn}
          onLogout={handleTimeout}
        />
      )}
    </div>
  );
}
