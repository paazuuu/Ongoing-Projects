import { useEffect, useSyncExternalStore } from 'react';
import { createHashRouter, Link, Navigate, Outlet, RouterProvider, useRouteError } from 'react-router-dom';
import { Toaster } from 'sonner';
import { useMediaQuery } from './lib/useMediaQuery';
import { boot, useIsAdmin, useStore } from './store/useStore';
import { buttonClass } from './components/ui/button';
import { EmptyState } from './components/ui/display';
import { TooltipProvider } from './components/ui/overlay';
import { AppShell } from './components/layout/AppShell';
import { AccessPage } from './pages/AccessPage';
import { joinCodeFromUrl } from './lib/invite';
import { ConnectionPage, LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';
import { MatrixPage } from './pages/MatrixPage';
import { CalendarPage } from './pages/CalendarPage';
import { BoardPage } from './pages/BoardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { ProjectFormPage } from './pages/ProjectFormPage';
import { MySchedulePage } from './pages/MySchedulePage';
import { WorkPlanPage } from './pages/WorkPlanPage';
import { MemberDetailPage, MembersPage, PartnersPage, VehiclesPage } from './pages/MastersPages';

const NotFound = () => (
  <EmptyState title="ページが見つかりません" action={<Link to="/" className={buttonClass()}>ホームへ</Link>} />
);

const ErrorScreen = () => {
  const error = useRouteError();
  console.error(error);
  return (
    <div className="flex h-dvh items-center justify-center">
      <EmptyState title="画面を表示できませんでした" action={<button type="button" className={buttonClass('primary')} onClick={() => window.location.reload()}>読み込み直す</button>}>
        入力済みのデータは残っています。読み込み直しても続く場合は、管理者に知らせてください。
      </EmptyState>
    </div>
  );
};

// 作業員が開いても空の画面になるだけだが（データはサーバーが渡さない）、迷わないように自分の予定へ送る
const AdminOnly = () => (useIsAdmin() ? <Outlet /> : <Navigate to="/me" replace />);

// ハッシュ方式なら、どの静的サーバーに置いても再読み込みやリンク共有ができる
const router = createHashRouter([
  {
    element: <AppShell />,
    errorElement: <ErrorScreen />,
    children: [
      { path: 'calendar', element: <CalendarPage /> },
      { path: 'projects', element: <ProjectsPage /> },
      { path: 'projects/:id', element: <ProjectDetailPage /> },
      { path: 'me', element: <MySchedulePage /> },
      {
        element: <AdminOnly />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'matrix', element: <MatrixPage /> },
          { path: 'board', element: <BoardPage /> },
          { path: 'projects/new', element: <ProjectFormPage /> },
          { path: 'projects/:id/edit', element: <ProjectFormPage /> },
          { path: 'workplan', element: <WorkPlanPage /> },
          { path: 'members', element: <MembersPage /> },
          { path: 'members/:id', element: <MemberDetailPage /> },
          { path: 'partners', element: <PartnersPage /> },
          { path: 'vehicles', element: <VehiclesPage /> },
          { path: 'access', element: <AccessPage /> },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

const useIsJoining = (): boolean =>
  useSyncExternalStore(
    (onChange) => {
      window.addEventListener('hashchange', onChange);
      return () => window.removeEventListener('hashchange', onChange);
    },
    () => joinCodeFromUrl() !== ''
  );

const App = () => {
  const mode = useStore((s) => s.mode);
  const hasUser = useStore((s) => s.user !== null);
  const isJoining = useIsJoining();
  const isWide = useMediaQuery('(min-width: 1024px)');

  useEffect(() => {
    void boot();
  }, []);

  if (mode === 'loading') {
    return <div role="status" className="flex h-dvh items-center justify-center text-sm text-muted-foreground">読み込んでいます…</div>;
  }

  if (mode === 'signedOut' || (mode === 'db' && isJoining)) return <LoginPage />;
  if (mode === 'offline' && !hasUser) return <ConnectionPage />;

  return (
    <TooltipProvider delayDuration={300}>
      <RouterProvider router={router} />
      <Toaster
        // スマホの下側はメニューやシートのボタンがあるので、上に出す
        position={isWide ? 'bottom-left' : 'top-center'}
        toastOptions={{
          classNames: {
            toast: '!pointer-events-auto !rounded-xl !border !border-border !bg-foreground !text-background !shadow-lg print:!hidden',
            actionButton: '!bg-background !text-foreground !font-bold !h-8 !px-3',
          },
        }}
      />
    </TooltipProvider>
  );
};

export default App;
