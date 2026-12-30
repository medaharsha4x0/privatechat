import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function AppShellSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading workspace session"
      className="flex min-h-screen flex-col bg-canvas text-ink lg:flex-row"
    >
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-line bg-surface p-5">
        <div className="h-7 w-36 rounded-md bg-elevated animate-pulse" />
        <div className="mt-8 space-y-2.5">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="h-10 w-full rounded-lg bg-elevated/80 animate-pulse" />
          ))}
        </div>
      </aside>
      <div className="flex flex-1 flex-col">
        <div className="flex h-16 items-center justify-between border-b border-line px-6 lg:px-8">
          <div className="h-5 w-28 rounded-md bg-elevated animate-pulse" />
          <div className="h-9 w-24 rounded-lg bg-elevated animate-pulse" />
        </div>
        <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-xl space-y-4 rounded-2xl border border-line bg-card p-8">
            <div className="h-11 w-11 rounded-xl bg-elevated animate-pulse" />
            <div className="h-7 w-56 rounded-md bg-elevated animate-pulse" />
            <div className="h-4 w-full rounded-md bg-elevated/80 animate-pulse" />
            <div className="h-4 w-4/5 rounded-md bg-elevated/80 animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
}

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireUsername?: boolean;
}

export function ProtectedRoute({ children, requireUsername = true }: ProtectedRouteProps) {
  const { user, profile, loading, profileLoading } = useAuth();
  const location = useLocation();

  if (loading || (user && profileLoading)) {
    return <AppShellSkeleton />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireUsername && !profile?.username) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
}
