"use client";

import { UserButton } from "@clerk/nextjs";
import {
  ChevronDown,
  Hash,
  Inbox,
  Lock,
  LogOut,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useChannels,
  useDeleteChannel,
  useJoinChannel,
  useLeaveChannel,
  useMe,
  useMyInvites,
  useWorkspace,
  useWorkspaces,
} from "@/hooks/use-synora-api";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/use-app-store";
import { CreateChannelDialog } from "./channel-dialog";
import { ChatPane } from "./chat-pane";
import { InviteMemberDialog, InvitesDialog } from "./invite-dialogs";
import { MembersPanel } from "./members-panel";
import {
  ConfirmWorkspaceActionDialog,
  CreateWorkspaceDialog,
  EditWorkspaceDialog,
  TransferOwnershipDialog,
} from "./workspace-dialogs";

const getInitials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export function WorkspaceShell() {
  const {
    activeWorkspaceId,
    activeChannelId,
    isMembersOpen,
    setActiveWorkspaceId,
    setActiveChannelId,
    toggleMembers,
    setMembersOpen,
  } = useAppStore();

  const [createWsOpen, setCreateWsOpen] = useState(false);
  const [editWsOpen, setEditWsOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [confirmMode, setConfirmMode] = useState<"delete" | "leave" | null>(
    null,
  );
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [inviteMemberOpen, setInviteMemberOpen] = useState(false);
  const [invitesOpen, setInvitesOpen] = useState(false);

  const { data: me } = useMe();
  const { data: workspaces = [], isLoading: wsLoading } = useWorkspaces();
  const { data: pendingInvites = [] } = useMyInvites("PENDING");

  const resolvedWorkspaceId =
    activeWorkspaceId && workspaces.some((w) => w.id === activeWorkspaceId)
      ? activeWorkspaceId
      : (workspaces[0]?.id ?? null);

  const { data: activeWorkspaceDetail } = useWorkspace(resolvedWorkspaceId);
  const { data: channels = [], isLoading: chLoading } =
    useChannels(resolvedWorkspaceId);

  const resolvedChannelId =
    activeChannelId && channels.some((c) => c.id === activeChannelId)
      ? activeChannelId
      : (channels[0]?.id ?? null);

  useEffect(() => {
    if (resolvedWorkspaceId !== activeWorkspaceId) {
      setActiveWorkspaceId(resolvedWorkspaceId);
    }
  }, [resolvedWorkspaceId, activeWorkspaceId, setActiveWorkspaceId]);

  useEffect(() => {
    if (resolvedChannelId !== activeChannelId) {
      setActiveChannelId(resolvedChannelId);
    }
  }, [resolvedChannelId, activeChannelId, setActiveChannelId]);

  const activeWorkspace =
    workspaces.find((w) => w.id === resolvedWorkspaceId) ?? null;
  const activeChannel =
    channels.find((c) => c.id === resolvedChannelId) ?? null;

  const myRole = activeWorkspace?.myRole ?? null;
  const isOwner = myRole === "OWNER";
  const isAdmin = myRole === "OWNER" || myRole === "ADMIN";

  const joinChannel = useJoinChannel(resolvedWorkspaceId ?? "");
  const leaveChannel = useLeaveChannel(resolvedWorkspaceId ?? "");
  const deleteChannel = useDeleteChannel(resolvedWorkspaceId ?? "");

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      {/* Workspace rail */}
      <aside className="flex w-14 shrink-0 flex-col items-center gap-2 border-r border-border bg-[#09090b] py-3">
        <div className="flex flex-1 flex-col items-center gap-2 overflow-y-auto">
          {wsLoading
            ? Array.from({ length: 3 }).map((_, idx) => (
                <Skeleton key={idx} className="size-9 rounded-lg" />
              ))
            : workspaces.map((workspace) => {
                const isActive = workspace.id === resolvedWorkspaceId;
                return (
                  <button
                    key={workspace.id}
                    type="button"
                    title={workspace.name}
                    onClick={() => setActiveWorkspaceId(workspace.id)}
                    className={cn(
                      "relative flex size-9 items-center justify-center rounded-lg border text-xs font-semibold transition-colors",
                      isActive
                        ? "border-zinc-500 bg-zinc-800 text-zinc-50"
                        : "border-transparent bg-muted text-muted-foreground hover:bg-secondary hover:text-foreground",
                    )}
                  >
                    {getInitials(workspace.name)}
                  </button>
                );
              })}

          <Button
            size="icon"
            variant="ghost"
            title="Create workspace"
            className="size-9 rounded-lg border border-dashed border-border text-muted-foreground hover:text-foreground"
            onClick={() => setCreateWsOpen(true)}
          >
            <Plus className="size-4" />
          </Button>
        </div>

        <div className="flex flex-col items-center gap-3 pt-2">
          <Button
            size="icon"
            variant="ghost"
            title="Invites"
            className="relative size-9 text-muted-foreground hover:text-foreground"
            onClick={() => setInvitesOpen(true)}
          >
            <Inbox className="size-4" />
            {pendingInvites.length > 0 ? (
              <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-info" />
            ) : null}
          </Button>
          <UserButton />
        </div>
      </aside>

      {/* Channels sidebar */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-[#0c0c0e]">
        <div className="flex h-12 items-center justify-between border-b border-border px-3">
          {activeWorkspace ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-sm font-medium hover:bg-muted"
                >
                  <span className="truncate">{activeWorkspace.name}</span>
                  <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-52">
                {isAdmin ? (
                  <>
                    <DropdownMenuItem
                      onClick={() => setInviteMemberOpen(true)}
                    >
                      <UserPlus className="size-3.5" />
                      Invite member
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setEditWsOpen(true)}>
                      Edit workspace
                    </DropdownMenuItem>
                  </>
                ) : null}
                {isOwner ? (
                  <>
                    <DropdownMenuItem onClick={() => setTransferOpen(true)}>
                      Transfer ownership
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setConfirmMode("delete")}
                    >
                      <Trash2 className="size-3.5" />
                      Delete workspace
                    </DropdownMenuItem>
                  </>
                ) : (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setConfirmMode("leave")}
                    >
                      <LogOut className="size-3.5" />
                      Leave workspace
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="px-1.5 text-sm font-medium text-muted-foreground">
              Synora
            </span>
          )}
        </div>

        <ScrollArea className="flex-1">
          <div className="p-2">
            {activeWorkspace ? (
              <>
                <div className="mb-1 flex items-center justify-between px-2 py-1">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Channels
                  </span>
                  {isAdmin ? (
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      title="Create channel"
                      onClick={() => setCreateChannelOpen(true)}
                    >
                      <Plus className="size-3.5" />
                    </Button>
                  ) : null}
                </div>
                <div className="space-y-0.5">
                  {chLoading
                    ? Array.from({ length: 4 }).map((_, idx) => (
                        <Skeleton key={idx} className="h-7 w-full rounded-md" />
                      ))
                    : channels.map((channel) => {
                        const isActive = channel.id === resolvedChannelId;
                        return (
                          <button
                            key={channel.id}
                            type="button"
                            onClick={() => setActiveChannelId(channel.id)}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                              isActive
                                ? "bg-secondary text-foreground"
                                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              {channel.visibility === "PRIVATE" ? (
                                <Lock className="size-3.5 shrink-0" />
                              ) : (
                                <Hash className="size-3.5 shrink-0" />
                              )}
                              <span className="truncate">{channel.name}</span>
                            </span>
                          </button>
                        );
                      })}
                </div>
              </>
            ) : null}
          </div>
        </ScrollArea>

        {me ? (
          <div className="flex h-12 items-center justify-between border-t border-border px-3">
            <span className="truncate text-xs font-medium text-zinc-300">
              {me.name}
            </span>
            {myRole ? (
              <Badge variant="outline" size="xs">
                {myRole}
              </Badge>
            ) : null}
          </div>
        ) : null}
      </aside>

      {/* Main area */}
      <main className="flex min-w-0 flex-1 flex-col bg-[#09090b]">
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
          {activeChannel ? (
            <div className="flex min-w-0 items-center gap-2">
              {activeChannel.visibility === "PRIVATE" ? (
                <Lock className="size-4 shrink-0 text-muted-foreground" />
              ) : (
                <Hash className="size-4 shrink-0 text-muted-foreground" />
              )}
              <span className="truncate text-sm font-medium">
                {activeChannel.name}
              </span>
              {activeChannel.isDefault ? (
                <Badge variant="secondary" size="xs">
                  default
                </Badge>
              ) : null}
            </div>
          ) : (
            <span className="text-sm text-muted-foreground">
              {activeWorkspace ? activeWorkspace.name : "Synora"}
            </span>
          )}

          {activeWorkspace ? (
            <div className="flex items-center gap-1">
              {activeChannel &&
              activeChannel.isMember &&
              !activeChannel.isDefault ? (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => leaveChannel.mutate(activeChannel.id)}
                >
                  Leave
                </Button>
              ) : null}
              {activeChannel && isAdmin && !activeChannel.isDefault ? (
                <Button
                  size="icon-xs"
                  variant="ghost"
                  title="Delete channel"
                  className="text-muted-foreground hover:text-destructive"
                  onClick={() =>
                    deleteChannel.mutate(activeChannel.id, {
                      onSuccess: () => setActiveChannelId(null),
                    })
                  }
                >
                  <Trash2 className="size-3.5" />
                </Button>
              ) : null}
              <Button
                size="icon-xs"
                variant={isMembersOpen ? "secondary" : "ghost"}
                title="Members"
                onClick={toggleMembers}
              >
                <Users className="size-3.5" />
              </Button>
            </div>
          ) : null}
        </header>

        {!activeWorkspace && !wsLoading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            <p className="text-sm text-muted-foreground">No workspaces</p>
            <Button size="sm" onClick={() => setCreateWsOpen(true)}>
              <Plus className="size-4" />
              Create workspace
            </Button>
          </div>
        ) : activeChannel ? (
          <ChatPane
            channelId={activeChannel.id}
            channelName={activeChannel.name}
            canSend={Boolean(activeChannel.isMember)}
            onJoinChannel={
              activeChannel.visibility === "PUBLIC"
                ? () => joinChannel.mutate(activeChannel.id)
                : undefined
            }
            isJoining={joinChannel.isPending}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            <p className="text-sm text-muted-foreground">No channels</p>
            {activeWorkspace && isAdmin ? (
              <Button size="sm" onClick={() => setCreateChannelOpen(true)}>
                <Plus className="size-4" />
                Create channel
              </Button>
            ) : null}
          </div>
        )}
      </main>

      {/* Members drawer */}
      {isMembersOpen && activeWorkspace && me ? (
        <MembersPanel
          workspaceId={activeWorkspace.id}
          currentUserId={me.id}
          myRole={myRole}
          onClose={() => setMembersOpen(false)}
        />
      ) : null}

      {/* Dialogs */}
      <CreateWorkspaceDialog
        open={createWsOpen}
        onOpenChange={setCreateWsOpen}
        onCreated={(id) => setActiveWorkspaceId(id)}
      />

      {activeWorkspace ? (
        <>
          <EditWorkspaceDialog
            key={`${activeWorkspace.id}-${editWsOpen}`}
            open={editWsOpen}
            onOpenChange={setEditWsOpen}
            workspace={activeWorkspace}
          />
          <CreateChannelDialog
            open={createChannelOpen}
            onOpenChange={setCreateChannelOpen}
            workspaceId={activeWorkspace.id}
            onCreated={(id) => setActiveChannelId(id)}
          />
          <InviteMemberDialog
            open={inviteMemberOpen}
            onOpenChange={setInviteMemberOpen}
            workspaceId={activeWorkspace.id}
            myRole={myRole}
          />
          {me ? (
            <TransferOwnershipDialog
              open={transferOpen}
              onOpenChange={setTransferOpen}
              workspaceId={activeWorkspace.id}
              currentUserId={me.id}
              members={activeWorkspaceDetail?.members ?? []}
              onTransferred={(left) => {
                if (left) setActiveWorkspaceId(null);
              }}
            />
          ) : null}
          {confirmMode ? (
            <ConfirmWorkspaceActionDialog
              open={Boolean(confirmMode)}
              onOpenChange={(open) => {
                if (!open) setConfirmMode(null);
              }}
              workspace={activeWorkspace}
              mode={confirmMode}
              onCompleted={() => setActiveWorkspaceId(null)}
            />
          ) : null}
        </>
      ) : null}

      <InvitesDialog
        open={invitesOpen}
        onOpenChange={setInvitesOpen}
        onAccepted={(workspaceId) => setActiveWorkspaceId(workspaceId)}
      />
    </div>
  );
}
