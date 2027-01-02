"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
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
import { Textarea } from "@/components/ui/textarea";
import {
  useCreateWorkspace,
  useDeleteWorkspace,
  useLeaveWorkspace,
  useTransferOwnership,
  useUpdateWorkspace,
} from "@/hooks/use-synora-api";
import type {
  PreviousOwnerAction,
  Workspace,
  WorkspaceMember,
} from "@/types/api";

interface CreateWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (workspaceId: string) => void;
}

export function CreateWorkspaceDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateWorkspaceDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const mutation = useCreateWorkspace();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !description.trim()) return;

    mutation.mutate(
      { name: name.trim(), description: description.trim() },
      {
        onSuccess: (workspace) => {
          setName("");
          setDescription("");
          onCreated(workspace.id);
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create workspace</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ws-name">Name</Label>
            <Input
              id="ws-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acme"
              maxLength={100}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ws-desc">Description</Label>
            <Textarea
              id="ws-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Workspace description"
              maxLength={500}
              rows={3}
              required
            />
          </div>
          {mutation.error ? (
            <p className="text-xs text-destructive">{mutation.error.message}</p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Creating..." : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: Workspace;
}

export function EditWorkspaceDialog({
  open,
  onOpenChange,
  workspace,
}: EditWorkspaceDialogProps) {
  const [name, setName] = useState(workspace.name);
  const [description, setDescription] = useState(workspace.description);
  const mutation = useUpdateWorkspace(workspace.id);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !description.trim()) return;

    mutation.mutate(
      { name: name.trim(), description: description.trim() },
      {
        onSuccess: () => onOpenChange(false),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit workspace</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edit-ws-name">Name</Label>
            <Input
              id="edit-ws-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-ws-desc">Description</Label>
            <Textarea
              id="edit-ws-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              rows={3}
              required
            />
          </div>
          {mutation.error ? (
            <p className="text-xs text-destructive">{mutation.error.message}</p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface TransferOwnershipDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  currentUserId: string;
  members: WorkspaceMember[];
  onTransferred: (leftWorkspace: boolean) => void;
}

export function TransferOwnershipDialog({
  open,
  onOpenChange,
  workspaceId,
  currentUserId,
  members,
  onTransferred,
}: TransferOwnershipDialogProps) {
  const candidates = members.filter((member) => member.userId !== currentUserId);
  const [newOwnerId, setNewOwnerId] = useState("");
  const [action, setAction] = useState<PreviousOwnerAction>("ADMIN");
  const mutation = useTransferOwnership(workspaceId);

  const selectedOwnerId =
    newOwnerId && candidates.some((c) => c.userId === newOwnerId)
      ? newOwnerId
      : (candidates[0]?.userId ?? "");

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedOwnerId) return;

    mutation.mutate(
      { newOwnerId: selectedOwnerId, previousOwnerAction: action },
      {
        onSuccess: () => {
          onTransferred(action === "LEAVE");
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Transfer ownership</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>New owner</Label>
            {candidates.length === 0 ? (
              <p className="text-xs text-muted-foreground">No other members.</p>
            ) : (
              <Select value={selectedOwnerId} onValueChange={setNewOwnerId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select member" />
                </SelectTrigger>
                <SelectContent>
                  {candidates.map((member) => (
                    <SelectItem key={member.userId} value={member.userId}>
                      {member.user.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>After transfer</Label>
            <Select
              value={action}
              onValueChange={(val) => setAction(val as PreviousOwnerAction)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ADMIN">Stay as Admin</SelectItem>
                <SelectItem value="MEMBER">Stay as Member</SelectItem>
                <SelectItem value="LEAVE">Leave workspace</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {mutation.error ? (
            <p className="text-xs text-destructive">{mutation.error.message}</p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!selectedOwnerId || mutation.isPending}
            >
              {mutation.isPending ? "Transferring..." : "Transfer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ConfirmWorkspaceActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: Workspace;
  mode: "delete" | "leave";
  onCompleted: () => void;
}

export function ConfirmWorkspaceActionDialog({
  open,
  onOpenChange,
  workspace,
  mode,
  onCompleted,
}: ConfirmWorkspaceActionDialogProps) {
  const deleteMutation = useDeleteWorkspace();
  const leaveMutation = useLeaveWorkspace();
  const isPending =
    mode === "delete" ? deleteMutation.isPending : leaveMutation.isPending;
  const error = mode === "delete" ? deleteMutation.error : leaveMutation.error;

  const handleConfirm = () => {
    const mutation = mode === "delete" ? deleteMutation : leaveMutation;
    mutation.mutate(workspace.id, {
      onSuccess: () => {
        onCompleted();
        onOpenChange(false);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {mode === "delete" ? "Delete workspace" : "Leave workspace"}
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{workspace.name}</p>
        {error ? (
          <p className="text-xs text-destructive">{error.message}</p>
        ) : null}
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={handleConfirm}
          >
            {isPending
              ? "..."
              : mode === "delete"
                ? "Delete"
                : "Leave"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
