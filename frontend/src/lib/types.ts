import type {
  DocumentBlockType,
  LabelColor,
  PlanId,
  ProjectStatus,
  Role,
  TaskPriority,
} from '@worksync/shared';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  plan: PlanId;
  role: Role;
  memberCount: number;
}

export interface SessionResponse {
  user: AuthUser;
  organizations: OrganizationSummary[];
  accessToken: string;
  expiresIn: number;
}

export interface OrganizationDetail {
  id: string;
  name: string;
  slug: string;
  plan: PlanId;
  createdAt: string;
  memberCount: number;
  yourRole: Role;
}

export interface Member {
  id: string;
  role: Role;
  joinedAt: string;
  user: AuthUser;
}

export interface Invitation {
  id: string;
  email: string;
  role: Role;
  expiresAt: string;
  createdAt: string;
  invitedBy: { name: string };
}

export interface InvitationPreview {
  email: string;
  role: Role;
  organizationName: string;
  organizationSlug: string;
  invitedByName: string;
  requiresSignup: boolean;
}

export interface ProjectSummary {
  id: string;
  key: string;
  name: string;
  status: ProjectStatus;
  dueDate: string | null;
  createdAt: string;
  _count: { tasks: number };
}

export interface ProjectDetail {
  id: string;
  key: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  startDate: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Column {
  id: string;
  projectId: string;
  name: string;
  position: number;
  /**
   * Landing here means the work is finished. Drives every completion metric —
   * without at least one such column a board reports totals only, because
   * status is column membership and nothing else says what "done" is.
   */
  isTerminal: boolean;
}

export interface TaskAssignee {
  member: { id: string; user: AuthUser };
}

export interface Comment {
  id: string;
  taskId: string;
  body: string;
  createdAt: string;
  author: AuthUser;
}

export interface Label {
  id: string;
  projectId: string;
  name: string;
  color: LabelColor;
  createdAt: string;
}

export interface TaskLabel {
  label: Label;
}

export type TaskActivityType =
  | 'CREATED'
  | 'MOVED'
  | 'ASSIGNEE_ADDED'
  | 'ASSIGNEE_REMOVED'
  | 'LABEL_ADDED'
  | 'LABEL_REMOVED'
  | 'PRIORITY_CHANGED'
  | 'COMMENT_ADDED';

export interface TaskActivity {
  id: string;
  taskId: string;
  type: TaskActivityType;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: Pick<AuthUser, 'id' | 'name' | 'avatarUrl'>;
}

export interface TaskSummary {
  id: string;
  key: string;
  title: string;
  priority: TaskPriority;
}

export interface Task {
  id: string;
  projectId: string;
  columnId: string;
  key: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  position: number;
  dueDate: string | null;
  estimateHours: number | null;
  parentTaskId: string | null;
  createdAt: string;
  updatedAt: string;
  assignees: TaskAssignee[];
  labels: TaskLabel[];
  subtasks: TaskSummary[];
  parentTask?: TaskSummary | null;
  comments?: Comment[];
  activities?: TaskActivity[];
  _count?: { comments: number; subtasks: number };
}

export interface DocumentBlock {
  id: string;
  documentId: string;
  type: DocumentBlockType;
  content: string;
  position: number;
}

export interface ProjectDocument {
  id: string;
  projectId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  blocks: DocumentBlock[];
}

export interface AnalyticsResponse {
  byPriority: Record<TaskPriority, number>;
  byColumn: { columnId: string; name: string; isTerminal: boolean; count: number }[];
  byAssignee: { memberId: string; name: string; count: number }[];
  createdPerDay: { date: string; count: number }[];
  /**
   * Present always, but `tracksCompletion` is false until a column on this board
   * is marked terminal. The client renders nothing rather than "0% done", which
   * on an unconfigured board is indistinguishable from a project that has
   * finished nothing.
   */
  completion: {
    tracksCompletion: boolean;
    totalTasks: number;
    doneTasks: number;
    openTasks: number;
  };
}

export interface DashboardTask {
  id: string;
  key: string;
  title: string;
  priority: TaskPriority;
  dueDate: string | null;
  projectId: string;
  projectName: string;
  columnName: string;
}

export interface DashboardActivity {
  id: string;
  type: TaskActivityType;
  createdAt: string;
  actor: AuthUser;
  task: { id: string; key: string; title: string; projectId: string };
}

export interface DashboardResponse {
  projectCount: number;
  taskCount: number;
  /**
   * True once any column in the workspace is marked `isTerminal`. Until then the
   * open/done split is meaningless — nothing has declared what finished means —
   * so the dashboard shows a plain total instead of reporting every task as
   * outstanding.
   */
  tracksCompletion: boolean;
  doneTaskCount: number;
  openTaskCount: number;
  myTaskCount: number;
  recentProjects: {
    id: string;
    key: string;
    name: string;
    status: ProjectStatus;
    updatedAt: string;
    taskCount: number;
  }[];
  myTasks: DashboardTask[];
  recentActivity: DashboardActivity[];
}

export interface BoardResponse {
  project: { id: string; key: string; name: string; status: ProjectStatus };
  columns: Column[];
  tasks: Task[];
}

export type NotificationType = 'TASK_ASSIGNED' | 'COMMENT_ADDED';

export interface WorkNotification {
  id: string;
  organizationId: string;
  recipientId: string;
  actorId: string;
  projectId: string;
  taskId: string;
  type: NotificationType;
  readAt: string | null;
  createdAt: string;
  actor: Pick<AuthUser, 'id' | 'name' | 'avatarUrl'>;
  project: { id: string; name: string };
  task: { id: string; key: string; title: string };
}

export interface NotificationsResponse {
  items: WorkNotification[];
  unreadCount: number;
}
