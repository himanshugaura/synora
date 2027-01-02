"use client";

import { useState } from "react";

import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useAcceptInvite,
  useDeclineInvite,
  useMyInvites,
  useSearchUsers,
  useSendInvite,
} from "@/hooks/use-synora-api";
import type { Role } from "@/types/api";

interface InviteMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  myRole: Role | null;
}

export function InviteMemberDialog({
  open,
  onOpenChange,
  workspaceId,
  myRole,
}: InviteMemberDialogProps) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<"ADMIN" | "MEMBER">("MEMBER");
  const { data: users = [], isFetching } = useSearchUsers(search);
  const sendInvite = useSendInvite(workspaceId);

  const handleInvite = (recipientId: string) => {
    sendInvite.mutate(
      { recipientId, role },
      {
        onSuccess: () => {
          setSearch("");
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite member</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="invite-search">Search user</Label>
            <Input
              id="invite-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name"
            />
          </div>
          {myRole === "OWNER" ? (
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select
                value={role}
                onValueChange={(val) => setRole(val as "ADMIN" | "MEMBER")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MEMBER">Member</SelectItem>
                  <SelectItem value="ADMIN">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="max-h-56 space-y-1 overflow-y-auto">
            {isFetching ? (
              <p className="py-2 text-xs text-muted-foreground">Searching...</p>
            ) : search.trim() && users.length === 0 ? (
              <p className="py-2 text-xs text-muted-foreground">No users found</p>
            ) : (
              users.map((user) => (
                <div
                  key={user.id}
                  className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2"
                >
                  <span className="truncate text-sm">{user.name}</span>
                  <Button
                    size="xs"
                    disabled={sendInvite.isPending}
                    onClick={() => handleInvite(user.id)}
                  >
                    Invite
                  </Button>
                </div>
              ))
            )}
          </div>
          {sendInvite.error ? (
            <p className="text-xs text-destructive">{sendInvite.error.message}</p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface InvitesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccepted: (workspaceId: string) => void;
}

export function InvitesDialog({
  open,
  onOpenChange,
  onAccepted,
}: InvitesDialogProps) {
  const { data: invites = [], isLoading } = useMyInvites("PENDING");
  const acceptMutation = useAcceptInvite();
  const declineMutation = useDeclineInvite();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invites</DialogTitle>
        </DialogHeader>
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {isLoading ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              Loading...
            </p>
          ) : invites.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No pending invites
            </p>
          ) : (
            invites.map((invite) => (
              <div
                key={invite.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {invite.workspace.name}
                    </span>
                    <Badge variant="outline" size="xs">
                      {invite.role}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {invite.inviter.name}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={declineMutation.isPending}
                    onClick={() => declineMutation.mutate(invite.id)}
                  >
                    Decline
                  </Button>
                  <Button
                    size="xs"
                    disabled={acceptMutation.isPending}
                    onClick={() =>
                      acceptMutation.mutate(invite.id, {
                        onSuccess: () => {
                          onAccepted(invite.workspaceId);
                          onOpenChange(false);
                        },
                      })
                    }
                  >
                    Accept
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
