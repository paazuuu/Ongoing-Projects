import { useEffect } from 'react';
import { createHashRouter, Link, RouterProvider, useRouteError } from 'react-router-dom';
import { Toaster } from 'sonner';
import { useMediaQuery } from './lib/useMediaQuery';
import { boot, useStore } from './store/useStore';
import { buttonClass } from './components/ui/button';
import { EmptyState } from './components/ui/display';
import { TooltipProvider } from './components/ui/overlay';
import { AppShell } from './components/layout/AppShell';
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

// ハッシュ方式なら、どの静的サーバーに置いても再読み込みやリンク共有ができる
const router = createHashRouter([
  {
    element: <AppShell />,
    errorElement: <ErrorScreen />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'matrix', element: <MatrixPage /> },
      { path: 'calendar', element: <CalendarPage /> },
      { path: 'board', element: <BoardPage /> },
      { path: 'projects', element: <ProjectsPage /> },
      { path: 'projects/new', element: <ProjectFormPage /> },
      { path: 'projects/:id', element: <ProjectDetailPage /> },
      { path: 'projects/:id/edit', element: <ProjectFormPage /> },
      { path: 'me', element: <MySchedulePage /> },
      { path: 'workplan', element: <WorkPlanPage /> },
      { path: 'members', element: <MembersPage /> },
      { path: 'members/:id', element: <MemberDetailPage /> },
      { path: 'partners', element: <PartnersPage /> },
      { path: 'vehicles', element: <VehiclesPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
], { future: { v7_relativeSplatPath: true } });

const App = () => {
  const mode = useStore((s) => s.mode);
  const isWide = useMediaQuery('(min-width: 1024px)');

  useEffect(() => {
    void boot();
  }, []);

  if (mode === 'loading') {
    return <div role="status" className="flex h-dvh items-center justify-center text-sm text-muted-foreground">読み込んでいます…</div>;
  }

  return (
    <TooltipProvider delayDuration={300}>
      <RouterProvider router={router} future={{ v7_startTransition: true }} />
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
