import {
  Building2, CalendarDays, Car, FolderKanban, Grid3x3, Home, KeyRound, LucideIcon, Printer, SquareUserRound, Trello, Users,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

const ADMIN_NAV: { title: string; items: NavItem[] }[] = [
  {
    title: '全体を見る',
    items: [
      { to: '/', label: 'ホーム', icon: Home },
      { to: '/matrix', label: '操配表', icon: Grid3x3 },
      { to: '/calendar', label: 'カレンダー', icon: CalendarDays },
      { to: '/board', label: 'ステータスボード', icon: Trello },
      { to: '/projects', label: '案件一覧', icon: FolderKanban },
    ],
  },
  {
    title: '自分の予定・印刷',
    items: [
      { to: '/me', label: 'マイスケジュール', icon: SquareUserRound },
      { to: '/workplan', label: '作業計画表', icon: Printer },
    ],
  },
  {
    title: '登録',
    items: [
      { to: '/members', label: '作業員', icon: Users },
      { to: '/partners', label: '協力業者', icon: Building2 },
      { to: '/vehicles', label: '車両', icon: Car },
      { to: '/access', label: '利用者', icon: KeyRound },
    ],
  },
];

// 作業員には、自分に関係する画面だけを出す
const WORKER_NAV: typeof ADMIN_NAV = [
  {
    title: '自分の予定と案件',
    items: [
      { to: '/me', label: 'マイスケジュール', icon: SquareUserRound },
      { to: '/calendar', label: 'カレンダー', icon: CalendarDays },
      { to: '/projects', label: '自分の案件', icon: FolderKanban },
    ],
  },
];

export const navGroups = (isAdmin: boolean): typeof ADMIN_NAV => (isAdmin ? ADMIN_NAV : WORKER_NAV);
