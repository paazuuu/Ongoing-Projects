import { ReactNode, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarDays, CalendarPlus, ChevronsLeft, ChevronsRight, CircleAlert, CloudOff, FolderPlus, HardDrive, Home,
  FolderKanban, LoaderCircle, Menu as MenuIcon, Plus, Search, Settings, SquareUserRound, Cloud,
} from 'lucide-react';
import { cn } from '../../lib/cn';
import { boot, useIsAdmin, useStore } from '../../store/useStore';
import { flush, useSync } from '../../store/sync';
import { openEvent, openPalette } from '../../store/ui';
import { Button, buttonClass } from '../ui/button';
import { Menu, MenuItem, Modal, Tooltip } from '../ui/overlay';
import { EventDialog } from '../shared/EventDialog';
import { CommandPalette } from './CommandPalette';
import { navGroups } from './nav';
import { SettingsMenu } from './SettingsMenu';

const COLLAPSED_KEY = 'koji-sidebar-collapsed';

const readCollapsed = (): boolean => {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
};

const Brand = ({ compact }: { compact?: boolean }) => (
  <span className="flex min-w-0 items-center gap-2.5">
    <span
      aria-hidden
      className="flex h-8 w-8 shrink-0 items-end overflow-hidden rounded-lg bg-primary"
    >
      {/* 工事現場の安全縞 */}
      <span className="h-2.5 w-full" style={{ background: 'repeating-linear-gradient(135deg, #f5b301 0 5px, #1b1f24 5px 10px)' }} />
    </span>
    {!compact && <span className="truncate text-sm font-bold leading-tight">工事・請負<br />プロジェクト管理</span>}
  </span>
);

const SaveStatus = ({ compact }: { compact?: boolean }) => {
  const mode = useStore((s) => s.mode);
  const sync = useSync();
  const view =
    sync.state === 'error'
      ? { icon: CircleAlert, text: '保存できていません', tone: 'text-danger' }
      : mode === 'offline'
        ? { icon: CloudOff, text: 'サーバーに接続できません', tone: 'text-warn' }
        : mode === 'local'
          ? { icon: HardDrive, text: 'この端末に保存しています', tone: 'text-muted-foreground' }
          : sync.state === 'saving'
            ? { icon: LoaderCircle, text: '保存中…', tone: 'text-muted-foreground' }
            : { icon: Cloud, text: 'サーバーに保存済み', tone: 'text-muted-foreground' };
  return (
    <span role="status" className={cn('flex items-center gap-1.5 text-xs', view.tone)} title={sync.message || view.text}>
      <view.icon className={cn('h-3.5 w-3.5 shrink-0', sync.state === 'saving' && 'animate-spin')} />
      <span className={compact ? 'sr-only' : ''}>{view.text}</span>
    </span>
  );
};

const NewMenu = ({ trigger, side = 'bottom' }: { trigger: ReactNode; side?: 'top' | 'bottom' }) => {
  const navigate = useNavigate();
  const isAdmin = useIsAdmin();
  return (
    <Menu trigger={trigger} align="start" side={side}>
      {isAdmin && (
        <MenuItem icon={<FolderPlus />} onSelect={() => navigate('/projects/new')}>
          案件を作る
        </MenuItem>
      )}
      <MenuItem icon={<CalendarPlus />} onSelect={() => openEvent({})}>
        {isAdmin ? '予定・休みを入れる' : '自分の休み・予定を入れる'}
      </MenuItem>
    </Menu>
  );
};

const Sidebar = () => {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const isAdmin = useIsAdmin();

  const toggle = () => {
    setCollapsed(!collapsed);
    try {
      window.localStorage.setItem(COLLAPSED_KEY, collapsed ? '0' : '1');
    } catch {
      // 次回は既定の幅で開く
    }
  };

  return (
    <aside className={cn('hidden shrink-0 flex-col border-r bg-card lg:flex print:hidden', collapsed ? 'w-16' : 'w-56')}>
      <div className={cn('flex items-center px-4 pb-3 pt-4', collapsed && 'justify-center px-0')}>
        <Brand compact={collapsed} />
      </div>

      <div className={cn('flex gap-2 px-3 pb-2', collapsed && 'flex-col items-center')}>
        <NewMenu
          trigger={
            <Button variant="primary" size={collapsed ? 'icon' : 'md'} className={collapsed ? '' : 'flex-1'} aria-label="新規作成">
              <Plus />
              {!collapsed && '新規作成'}
            </Button>
          }
        />
        <Tooltip content="検索（Ctrl / ⌘ + K）" side={collapsed ? 'right' : 'bottom'}>
          <Button size="icon" onClick={openPalette} aria-label="検索">
            <Search />
          </Button>
        </Tooltip>
      </div>

      <nav aria-label="メインメニュー" className="scroll-thin flex-1 space-y-4 overflow-y-auto px-3 py-2">
        {navGroups(isAdmin).map((group) => (
          <div key={group.title}>
            {!collapsed && <p className="px-2.5 pb-1 text-xs text-muted-foreground">{group.title}</p>}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const link = (
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    aria-label={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors',
                        collapsed && 'justify-center px-0',
                        isActive ? 'bg-accent font-bold text-accent-foreground' : 'hover:bg-muted'
                      )
                    }
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    {!collapsed && item.label}
                  </NavLink>
                );
                return (
                  <li key={item.to}>
                    {collapsed ? (
                      <Tooltip content={item.label} side="right">
                        <span className="block">{link}</span>
                      </Tooltip>
                    ) : (
                      link
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn('border-t p-3', collapsed && 'flex flex-col items-center gap-1')}>
        <div className={cn('px-2.5 pb-2', collapsed && 'px-0')}>
          <SaveStatus compact={collapsed} />
        </div>
        <div className={cn('flex justify-between', collapsed && 'flex-col')}>
          <SettingsMenu
            trigger={
              <Button variant="ghost" size={collapsed ? 'icon-sm' : 'sm'} aria-label="設定">
                <Settings />
                {!collapsed && '設定'}
              </Button>
            }
          />
          <Button variant="ghost" size="icon-sm" onClick={toggle} aria-label={collapsed ? 'メニューを広げる' : 'メニューを畳む'}>
            {collapsed ? <ChevronsRight /> : <ChevronsLeft />}
          </Button>
        </div>
      </div>
    </aside>
  );
};

const MobileBar = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = useIsAdmin();
  const tab = 'flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px]';
  const link = ({ isActive }: { isActive: boolean }) =>
    cn(tab, isActive ? 'font-bold text-primary' : 'text-muted-foreground');

  return (
    <>
      <nav
        aria-label="メインメニュー"
        className="flex shrink-0 items-center border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
      >
        {isAdmin && (
          <NavLink to="/" end className={link}>
            <Home className="h-5 w-5" />
            ホーム
          </NavLink>
        )}
        <NavLink to="/me" className={link}>
          <SquareUserRound className="h-5 w-5" />
          自分の予定
        </NavLink>
        {!isAdmin && (
          <NavLink to="/projects" className={link}>
            <FolderKanban className="h-5 w-5" />
            自分の案件
          </NavLink>
        )}
        <div className="flex flex-1 justify-center">
          <NewMenu
            side="top"
            trigger={
              <Button variant="primary" size="icon" className="h-12 w-12 rounded-full md:h-12 md:w-12" aria-label="新規作成">
                <Plus className="!h-6 !w-6" />
              </Button>
            }
          />
        </div>
        <NavLink to="/calendar" className={link}>
          <CalendarDays className="h-5 w-5" />
          カレンダー
        </NavLink>
        <button type="button" onClick={() => setMenuOpen(true)} className={cn(tab, 'text-muted-foreground')}>
          <MenuIcon className="h-5 w-5" />
          メニュー
        </button>
      </nav>

      <Modal open={menuOpen} onOpenChange={setMenuOpen} title="メニュー">
        <Button
          className="mb-4 w-full justify-start font-normal text-muted-foreground"
          onClick={() => {
            setMenuOpen(false);
            openPalette();
          }}
        >
          <Search />
          {isAdmin ? '案件・作業員を検索' : '案件を検索'}
        </Button>
        {navGroups(isAdmin).map((group) => (
          <div key={group.title} className="mb-4">
            <p className="pb-1.5 text-xs text-muted-foreground">{group.title}</p>
            <div className="grid grid-cols-2 gap-2">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    cn('flex h-12 items-center gap-2.5 rounded-lg border px-3 text-sm', isActive && 'border-primary bg-accent font-bold')
                  }
                >
                  <item.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between border-t pt-3">
          <SaveStatus />
          <SettingsMenu
            trigger={
              <Button variant="ghost" size="sm">
                <Settings />
                設定
              </Button>
            }
          />
        </div>
      </Modal>
    </>
  );
};

const Notice = ({ children, action }: { children: ReactNode; action: ReactNode }) => (
  <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-warn-soft px-4 py-2 text-sm text-warn print:hidden">
    <CircleAlert className="h-4 w-4 shrink-0" />
    <span className="min-w-0 flex-1">{children}</span>
    {action}
  </div>
);

export const AppShell = () => {
  const mode = useStore((s) => s.mode);
  const sync = useSync();
  const { pathname } = useLocation();
  const actionClass = buttonClass('secondary', 'sm', 'text-foreground');

  return (
    <div className="flex h-dvh print:block print:h-auto">
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">
        本文へ移動
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col print:block">
        {mode === 'offline' && (
          <Notice action={<button type="button" className={actionClass} onClick={() => void boot()}>再接続</button>}>
            サーバーに接続できません。前回読み込んだ内容を表示しています（変更はできません）。
          </Notice>
        )}
        {mode === 'db' && sync.state === 'error' && (
          <Notice action={<button type="button" className={actionClass} onClick={() => void flush()}>もう一度保存</button>}>
            保存できていない変更があります。この画面を閉じないでください。
          </Notice>
        )}
        {/* 画面を移ったら一番上から見せる */}
        <main id="main" key={pathname} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto outline-none print:overflow-visible">
          <Outlet />
        </main>
        <MobileBar />
      </div>
      <CommandPalette />
      <EventDialog />
    </div>
  );
};
