export type Role = "OWNER" | "ADMIN" | "MEMBER";
export type ChannelVisibility = "PUBLIC" | "PRIVATE";
export type InviteStatus = "PENDING" | "ACCEPTED" | "DECLINED";
export type SyncStatus = "PENDING" | "SYNCED" | "FAILED";
export type PreviousOwnerAction = "ADMIN" | "MEMBER" | "LEAVE";

export interface UserSummary {
  id: string;
  name: string;
  email?: string | null;
}

export interface User extends UserSummary {
  clerkId?: string;
  streamSyncStatus?: SyncStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  createdBy: UserSummary;
  myRole: Role | null;
  _count: {
    members: number;
    channels: number;
    invites?: number;
  };
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId: string;
  role: Role;
  joinedAt: string;
  updatedAt: string;
  user: UserSummary;
}

export interface WorkspaceDetail extends Workspace {
  members: WorkspaceMember[];
}

export interface Channel {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  visibility: ChannelVisibility;
  isDefault: boolean;
  syncStatus: SyncStatus;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy?: UserSummary | null;
  isMember?: boolean;
  _count: {
    members: number;
  };
}

export interface ChannelMember {
  id: string;
  channelId: string;
  workspaceMemberId: string;
  joinedAt: string;
  syncStatus: SyncStatus;
  workspaceMember: {
    id: string;
    role: Role;
    user: UserSummary;
  };
}

export interface ChannelDetail extends Channel {
  members: ChannelMember[];
}

export interface WorkspaceInvite {
  id: string;
  workspaceId: string;
  inviterId: string;
  recipientId: string;
  role: Role;
  status: InviteStatus;
  createdAt: string;
  updatedAt: string;
  workspace: {
    id: string;
    name: string;
    description: string;
  };
  inviter: UserSummary;
  recipient: UserSummary;
}

export interface StreamTokenResponse {
  apiKey: string;
  token: string;
  user: UserSummary;
}
