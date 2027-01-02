"use client";

import { MoreHorizontal, X } from "lucide-react";

import { Badge } from "@/components/reui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useKickMember,
  useUpdateMemberRole,
  useWorkspaceMembers,
} from "@/hooks/use-synora-api";
import type { Role } from "@/types/api";

interface MembersPanelProps {
  workspaceId: string;
  currentUserId: string;
  myRole: Role | null;
  onClose: () => void;
}

const roleBadgeVariant = (role: Role) => {
  if (role === "OWNER") return "info-light" as const;
  if (role === "ADMIN") return "warning-light" as const;
  return "secondary" as const;
};

const getInitials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export function MembersPanel({
  workspaceId,
  currentUserId,
  myRole,
  onClose,
}: MembersPanelProps) {
  const { data: members = [], isLoading } = useWorkspaceMembers(workspaceId);
  const updateRole = useUpdateMemberRole(workspaceId);
  const kickMember = useKickMember(workspaceId);

  return (
    <aside className="flex w-64 shrink-0 flex-col border-l border-border bg-[#0c0c0e]">
      <div className="flex h-12 items-center justify-between border-b border-border px-4">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Members ({members.length})
        </span>
        <Button size="icon-xs" variant="ghost" onClick={onClose}>
          <X className="size-3.5" />
        </Button>
      </div>
      <ScrollArea className="flex-1">
        <div className="space-y-1 p-2">
          {isLoading
            ? Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-2.5 px-2 py-1.5">
                  <Skeleton className="size-7 rounded-full" />
                  <Skeleton className="h-3.5 w-28" />
                </div>
              ))
            : members.map((member) => {
                const isSelf = member.userId === currentUserId;
                const canChangeRole =
                  myRole === "OWNER" && !isSelf && member.role !== "OWNER";
                const canKick =
                  !isSelf &&
                  member.role !== "OWNER" &&
                  (myRole === "OWNER" ||
                    (myRole === "ADMIN" && member.role === "MEMBER"));

                return (
                  <div
                    key={member.id}
                    className="group flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-muted/60"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar className="size-7">
                        <AvatarFallback className="bg-secondary text-[10px]">
                          {getInitials(member.user.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm leading-tight">
                          {member.user.name}
                        </p>
                        <Badge
                          variant={roleBadgeVariant(member.role)}
                          size="xs"
                          className="mt-0.5"
                        >
                          {member.role}
                        </Badge>
                      </div>
                    </div>
                    {canChangeRole || canKick ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            className="opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100"
                          >
                            <MoreHorizontal className="size-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {canChangeRole ? (
                            <DropdownMenuItem
                              onClick={() =>
                                updateRole.mutate({
                                  workspaceMemberId: member.id,
                                  role:
                                    member.role === "ADMIN"
                                      ? "MEMBER"
                                      : "ADMIN",
                                })
                              }
                            >
                              {member.role === "ADMIN"
                                ? "Set as Member"
                                : "Set as Admin"}
                            </DropdownMenuItem>
                          ) : null}
                          {canKick ? (
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => kickMember.mutate(member.id)}
                            >
                              Remove
                            </DropdownMenuItem>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </div>
                );
              })}
        </div>
      </ScrollArea>
    </aside>
  );
}
