export interface Member {
  id: string;
  name: string;
  team: string;
  qualifications: string[];
  availableHours: {
    start: string;
    end: string;
  };
  availableAreas: string[];
  notes: string;
  isActive: boolean; // 論理削除フラグ
  createdAt: string;
  updatedAt: string;
}

export type ProjectWorkflowStatus = 'todo' | 'in_progress' | 'done';
export type ProjectPriority = 'low' | 'medium' | 'high';

export interface Project {
  id: string;
  name: string;
  jobNo?: string; // JOB No.（案件番号）
  customerName?: string; // 顧客名
  salesRep?: string; // 営業担当
  orderType?: string; // 発注形態
  date: string; // 開始日（YYYY-MM-DD）
  endDate?: string; // 終了日（複数日にまたがる場合。未設定なら date と同日=単日）
  workTime: {
    start: string;
    end: string;
  };
  location: string;
  workContent: string;
  requiredMembers: number;
  notes: string;
  assignedMembers: string[];
  memberTimes?: { [memberId: string]: { start: string; end: string } }; // 作業員ごとの始/終（未設定は案件全体の作業時間）
  memberRoleCodes?: { [memberId: string]: string }; // 作業員ごとの作業/役割の略号（操配表の副セル：幅・真・下・W・10t 等）
  leadMemberId?: string; // リーダー（担当）メンバーID
  contactMemberId?: string; // 連絡係メンバーID（臨時で変わることがある）
  assignedVehicleIds?: string[]; // 社有車両の割当
  externalPartners: ExternalPartnerAssignment[]; // 協力業者配置情報
  labelIds: string[];
  workflowStatus: ProjectWorkflowStatus;
  priority: ProjectPriority;
  checklistSummary?: { total: number; done: number };
  isActive: boolean; // 論理削除フラグ
  createdAt: string;
  updatedAt: string;
}

export interface Label {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

// TIMETREE風カレンダーの軽量な予定（プロジェクトとは別枠のスケジュール）
export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  isAllDay: boolean;
  startTime?: string; // HH:mm（終日でない場合）
  endTime?: string; // HH:mm
  color: string; // 表示色（TIMETREEのカラーラベル相当）
  memo: string;
  memberIds: string[]; // ひも付く作業員（空=全体/共有の予定）
  createdBy?: string; // 入れた人の利用者ID（作業員は自分で入れた予定だけ直せる）
  eventType?: string; // 勤怠・予定の種別コード（EVENT_TYPES の code。未設定=自由な予定）
  createdAt: string;
  updatedAt: string;
}

// 予定フォームの入力値
export interface EventFormData {
  title: string;
  date: string;
  isAllDay: boolean;
  startTime: string;
  endTime: string;
  color: string;
  memo: string;
  memberIds: string[];
  eventType: string; // 勤怠・予定の種別コード（空=自由な予定）
}

export interface ChecklistItem {
  id: string;
  projectId: string;
  content: string;
  isDone: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  id: string;
  projectId: string;
  authorId?: string | null;
  authorName: string | null;
  body: string;
  createdAt: string;
}

export interface ExternalPartner {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// 社有車両（作業計画表の車両手配欄：営業車・連絡車・Wキャブ・レンタカー・機動 等）
export type VehicleCategory =
  | 'sales' // 営業車
  | 'liaison' // 連絡車
  | 'wcab' // Wキャブ
  | 'rental' // レンタカー
  | 'mobile' // 機動
  | 'other'; // その他

export interface Vehicle {
  id: string;
  name: string; // 車両名・呼称
  category: VehicleCategory;
  plateNumber?: string; // 車番・ナンバー
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// 下請 / 傭車 の区分
export type PartnerKind = 'subcontractor' | 'hired_vehicle';

export interface ExternalPartnerAssignment {
  partnerId: string;
  kind?: PartnerKind; // 下請(subcontractor) / 傭車(hired_vehicle)。未設定は下請扱い
  memberCount: number; // 数（人数・台数）
  representativeName: string; // 代表者名（傭車の場合はドライバー氏名）
  startTime?: string; // 始
  endTime?: string; // 終
  vehicleNumber?: string; // 車番（傭車）
  vehicleType?: string; // 車種（傭車）
}

// 二重配置（時間が重なる案件）または、不在なのに配置されている状態
export interface ConflictAlert {
  id: string;
  kind: 'double' | 'absence';
  memberId: string;
  memberName: string;
  projectIds: string[]; // double は2件、absence は1件
  projectNames: string[];
  start: string; // 重なりの初日
  end: string; // 重なりの最終日
  detail: string; // 時刻や休暇の種別など
}

// ログインしている人。admin=管理者（すべて）/ worker=作業員（自分の案件と予定だけ）
export interface SessionUser {
  id: string;
  name: string;
  role: 'admin' | 'worker';
  memberId: string | null;
}

// 利用者管理の一覧
export interface Account extends SessionUser {
  deviceCount: number;
  lastSeenAt: string | null;
  inviteExpiresAt: string | null;
}

export type AttachmentVisibility = 'members' | 'admin';

export interface Attachment {
  id: string;
  projectId: string;
  fileName: string;
  mimeType: string;
  size: number;
  visibility: AttachmentVisibility; // members=案件のメンバーも見られる / admin=管理者のみ
  uploadedBy: string | null;
  uploadedByName: string;
  createdAt: string;
}
