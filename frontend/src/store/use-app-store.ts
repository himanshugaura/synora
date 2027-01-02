"use client";

import { create } from "zustand";

interface AppState {
  activeWorkspaceId: string | null;
  activeChannelId: string | null;
  isMembersOpen: boolean;
  setActiveWorkspaceId: (workspaceId: string | null) => void;
  setActiveChannelId: (channelId: string | null) => void;
  setMembersOpen: (open: boolean) => void;
  toggleMembers: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeWorkspaceId: null,
  activeChannelId: null,
  isMembersOpen: false,
  setActiveWorkspaceId: (activeWorkspaceId) =>
    set({ activeWorkspaceId, activeChannelId: null }),
  setActiveChannelId: (activeChannelId) => set({ activeChannelId }),
  setMembersOpen: (isMembersOpen) => set({ isMembersOpen }),
  toggleMembers: () =>
    set((state) => ({ isMembersOpen: !state.isMembersOpen })),
}));
