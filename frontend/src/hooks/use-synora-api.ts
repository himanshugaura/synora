"use client";

import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiRequest } from "@/lib/api";
import type {
  Channel,
  ChannelDetail,
  ChannelVisibility,
  InviteStatus,
  PreviousOwnerAction,
  StreamTokenResponse,
  User,
  UserSummary,
  Workspace,
  WorkspaceDetail,
  WorkspaceInvite,
  WorkspaceMember,
} from "@/types/api";

export const queryKeys = {
  me: ["me"] as const,
  workspaces: ["workspaces"] as const,
  workspace: (workspaceId: string) => ["workspace", workspaceId] as const,
  channels: (workspaceId: string) => ["channels", workspaceId] as const,
  channel: (workspaceId: string, channelId: string) =>
    ["channel", workspaceId, channelId] as const,
  members: (workspaceId: string) => ["members", workspaceId] as const,
  workspaceInvites: (workspaceId: string) =>
    ["workspace-invites", workspaceId] as const,
  myInvites: ["my-invites"] as const,
  users: (search: string) => ["users", search] as const,
  streamToken: ["stream-token"] as const,
};

function useTokenFetcher() {
  const { getToken } = useAuth();
  return async () => {
    const token = await getToken();
    if (!token) throw new Error("Not authenticated");
    return token;
  };
}

export function useMe() {
  const getToken = useTokenFetcher();
  const { isSignedIn } = useAuth();

  return useQuery({
    queryKey: queryKeys.me,
    enabled: Boolean(isSignedIn),
    queryFn: async () => {
      const token = await getToken();
      const res = await apiRequest<{ user: User }>("/auth/me", { token });
      return res.user;
    },
  });
}

export function useWorkspaces() {
  const getToken = useTokenFetcher();
  const { isSignedIn } = useAuth();

  return useQuery({
    queryKey: queryKeys.workspaces,
    enabled: Boolean(isSignedIn),
    queryFn: async () => {
      const token = await getToken();
      const res = await apiRequest<{ workspaces: Workspace[] }>("/workspaces", {
        token,
      });
      return res.workspaces;
    },
  });
}

export function useWorkspace(workspaceId: string | null) {
  const getToken = useTokenFetcher();

  return useQuery({
    queryKey: queryKeys.workspace(workspaceId ?? ""),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const token = await getToken();
      const res = await apiRequest<{ workspace: WorkspaceDetail }>(
        `/workspaces/${workspaceId}`,
        { token },
      );
      return res.workspace;
    },
  });
}

export function useCreateWorkspace() {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { name: string; description: string }) => {
      const token = await getToken();
      const res = await apiRequest<{ workspace: Workspace }>("/workspaces", {
        method: "POST",
        token,
        body: payload,
      });
      return res.workspace;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
    },
  });
}

export function useUpdateWorkspace(workspaceId: string) {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { name?: string; description?: string }) => {
      const token = await getToken();
      const res = await apiRequest<{ workspace: Workspace }>(
        `/workspaces/${workspaceId}`,
        {
          method: "PATCH",
          token,
          body: payload,
        },
      );
      return res.workspace;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
      queryClient.invalidateQueries({
        queryKey: queryKeys.workspace(workspaceId),
      });
    },
  });
}

export function useDeleteWorkspace() {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (workspaceId: string) => {
      const token = await getToken();
      return apiRequest<{ workspaceId: string }>(`/workspaces/${workspaceId}`, {
        method: "DELETE",
        token,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
    },
  });
}

export function useTransferOwnership(workspaceId: string) {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      newOwnerId: string;
      previousOwnerAction: PreviousOwnerAction;
    }) => {
      const token = await getToken();
      return apiRequest(`/workspaces/${workspaceId}/transfer-ownership`, {
        method: "POST",
        token,
        body: payload,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
      queryClient.invalidateQueries({
        queryKey: queryKeys.workspace(workspaceId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.members(workspaceId),
      });
    },
  });
}

export function useLeaveWorkspace() {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (workspaceId: string) => {
      const token = await getToken();
      return apiRequest(`/workspaces/${workspaceId}/leave`, {
        method: "POST",
        token,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
    },
  });
}

export function useChannels(workspaceId: string | null) {
  const getToken = useTokenFetcher();

  return useQuery({
    queryKey: queryKeys.channels(workspaceId ?? ""),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const token = await getToken();
      const res = await apiRequest<{ channels: Channel[] }>(
        `/workspaces/${workspaceId}/channels`,
        { token },
      );
      return res.channels;
    },
  });
}

export function useChannel(
  workspaceId: string | null,
  channelId: string | null,
) {
  const getToken = useTokenFetcher();

  return useQuery({
    queryKey: queryKeys.channel(workspaceId ?? "", channelId ?? ""),
    enabled: Boolean(workspaceId && channelId),
    queryFn: async () => {
      const token = await getToken();
      const res = await apiRequest<{ channel: ChannelDetail }>(
        `/workspaces/${workspaceId}/channels/${channelId}`,
        { token },
      );
      return res.channel;
    },
  });
}

export function useCreateChannel(workspaceId: string) {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      name: string;
      description?: string;
      visibility: ChannelVisibility;
      isDefault?: boolean;
    }) => {
      const token = await getToken();
      const res = await apiRequest<{ channel: Channel }>(
        `/workspaces/${workspaceId}/channels`,
        {
          method: "POST",
          token,
          body: payload,
        },
      );
      return res.channel;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.channels(workspaceId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
    },
  });
}

export function useJoinChannel(workspaceId: string) {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (channelId: string) => {
      const token = await getToken();
      return apiRequest(
        `/workspaces/${workspaceId}/channels/${channelId}/join`,
        {
          method: "POST",
          token,
        },
      );
    },
    onSuccess: (_data, channelId) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.channels(workspaceId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.channel(workspaceId, channelId),
      });
    },
  });
}

export function useLeaveChannel(workspaceId: string) {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (channelId: string) => {
      const token = await getToken();
      return apiRequest(
        `/workspaces/${workspaceId}/channels/${channelId}/leave`,
        {
          method: "POST",
          token,
        },
      );
    },
    onSuccess: (_data, channelId) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.channels(workspaceId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.channel(workspaceId, channelId),
      });
    },
  });
}

export function useDeleteChannel(workspaceId: string) {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (channelId: string) => {
      const token = await getToken();
      return apiRequest(`/workspaces/${workspaceId}/channels/${channelId}`, {
        method: "DELETE",
        token,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.channels(workspaceId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
    },
  });
}

export function useWorkspaceMembers(workspaceId: string | null) {
  const getToken = useTokenFetcher();

  return useQuery({
    queryKey: queryKeys.members(workspaceId ?? ""),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const token = await getToken();
      const res = await apiRequest<{ members: WorkspaceMember[] }>(
        `/workspaces/${workspaceId}/members`,
        { token },
      );
      return res.members;
    },
  });
}

export function useUpdateMemberRole(workspaceId: string) {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      workspaceMemberId: string;
      role: "ADMIN" | "MEMBER";
    }) => {
      const token = await getToken();
      return apiRequest(
        `/workspaces/${workspaceId}/members/${payload.workspaceMemberId}/role`,
        {
          method: "PATCH",
          token,
          body: { role: payload.role },
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.members(workspaceId),
      });
    },
  });
}

export function useKickMember(workspaceId: string) {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (workspaceMemberId: string) => {
      const token = await getToken();
      return apiRequest(
        `/workspaces/${workspaceId}/members/${workspaceMemberId}`,
        {
          method: "DELETE",
          token,
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.members(workspaceId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
    },
  });
}

export function useMyInvites(status?: InviteStatus) {
  const getToken = useTokenFetcher();
  const { isSignedIn } = useAuth();

  return useQuery({
    queryKey: [...queryKeys.myInvites, status ?? "ALL"],
    enabled: Boolean(isSignedIn),
    queryFn: async () => {
      const token = await getToken();
      const qs = status ? `?status=${status}` : "";
      const res = await apiRequest<{ invites: WorkspaceInvite[] }>(
        `/invites${qs}`,
        { token },
      );
      return res.invites;
    },
  });
}

export function useSendInvite(workspaceId: string) {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      recipientId: string;
      role: "ADMIN" | "MEMBER";
    }) => {
      const token = await getToken();
      return apiRequest<{ invite: WorkspaceInvite }>(
        `/workspaces/${workspaceId}/invites`,
        {
          method: "POST",
          token,
          body: payload,
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceInvites(workspaceId),
      });
    },
  });
}

export function useAcceptInvite() {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (inviteId: string) => {
      const token = await getToken();
      return apiRequest(`/invites/${inviteId}/accept`, {
        method: "POST",
        token,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myInvites });
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
    },
  });
}

export function useDeclineInvite() {
  const getToken = useTokenFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (inviteId: string) => {
      const token = await getToken();
      return apiRequest(`/invites/${inviteId}/decline`, {
        method: "POST",
        token,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myInvites });
    },
  });
}

export function useSearchUsers(search: string) {
  const getToken = useTokenFetcher();

  return useQuery({
    queryKey: queryKeys.users(search),
    enabled: search.trim().length > 0,
    queryFn: async () => {
      const token = await getToken();
      const res = await apiRequest<{ users: UserSummary[] }>(
        `/users?search=${encodeURIComponent(search.trim())}&limit=10`,
        { token },
      );
      return res.users;
    },
  });
}

export function useStreamToken() {
  const getToken = useTokenFetcher();
  const { isSignedIn } = useAuth();

  return useQuery({
    queryKey: queryKeys.streamToken,
    enabled: Boolean(isSignedIn),
    staleTime: 45 * 60 * 1000,
    queryFn: async () => {
      const token = await getToken();
      return apiRequest<StreamTokenResponse>("/stream/token", { token });
    },
  });
}
