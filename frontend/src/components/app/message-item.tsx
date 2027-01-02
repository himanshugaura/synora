"use client";

import { Download, FileText, CornerUpLeft, MessageSquareText } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

export interface ChatAttachment {
  type: "image" | "file";
  url: string;
  thumbUrl?: string;
  title: string;
  fileSize?: number;
}

export interface ChatMessage {
  id: string;
  text: string;
  createdAt: string;
  userId: string;
  userName: string;
  parentId?: string;
  replyCount: number;
  attachments: ChatAttachment[];
  quotedMessage?: {
    id: string;
    userName: string;
    text: string;
  };
}

export const formatFileSize = (bytes?: number) => {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const getInitials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

const formatTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

interface MessageItemProps {
  message: ChatMessage;
  onQuote?: (message: ChatMessage) => void;
  onOpenThread?: (message: ChatMessage) => void;
  isThreadView?: boolean;
}

export function MessageItem({
  message,
  onQuote,
  onOpenThread,
  isThreadView = false,
}: MessageItemProps) {
  return (
    <div className="group relative -mx-2 flex items-start gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/30">
      <Avatar className="mt-0.5 size-8 shrink-0">
        <AvatarFallback className="bg-secondary text-xs">
          {getInitials(message.userName)}
        </AvatarFallback>
      </Avatar>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-medium">{message.userName}</span>
          <span className="text-[11px] text-muted-foreground">
            {formatTime(message.createdAt)}
          </span>
        </div>

        {message.quotedMessage ? (
          <div className="flex items-center gap-2 rounded-sm border-l-2 border-zinc-600 bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground">
            <span className="shrink-0 font-medium text-zinc-300">
              {message.quotedMessage.userName}
            </span>
            <span className="truncate">
              {message.quotedMessage.text || "Attachment"}
            </span>
          </div>
        ) : null}

        {message.text ? (
          <p className="whitespace-pre-wrap break-words text-sm text-zinc-200">
            {message.text}
          </p>
        ) : null}

        {message.attachments.length > 0 ? (
          <div className="flex flex-wrap gap-2 pt-1">
            {message.attachments.map((att, idx) =>
              att.type === "image" ? (
                <a
                  key={`${message.id}-att-${idx}`}
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block overflow-hidden rounded-lg border border-border bg-muted/30 transition-opacity hover:opacity-90"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={att.thumbUrl ?? att.url}
                    alt={att.title}
                    className="max-h-60 max-w-xs object-cover"
                    loading="lazy"
                  />
                </a>
              ) : (
                <a
                  key={`${message.id}-att-${idx}`}
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={att.title}
                  className="flex max-w-xs items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs transition-colors hover:bg-muted"
                >
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-zinc-200">
                      {att.title}
                    </p>
                    {att.fileSize ? (
                      <p className="text-[10px] text-muted-foreground">
                        {formatFileSize(att.fileSize)}
                      </p>
                    ) : null}
                  </div>
                  <Download className="size-3.5 shrink-0 text-muted-foreground" />
                </a>
              ),
            )}
          </div>
        ) : null}

        {!isThreadView && message.replyCount > 0 && onOpenThread ? (
          <button
            type="button"
            onClick={() => onOpenThread(message)}
            className="mt-1 inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs text-zinc-400 transition-colors hover:bg-secondary hover:text-zinc-200"
          >
            <MessageSquareText className="size-3" />
            <span>
              {message.replyCount}{" "}
              {message.replyCount === 1 ? "reply" : "replies"}
            </span>
          </button>
        ) : null}
      </div>

      {!isThreadView && (onQuote || onOpenThread) ? (
        <div className="absolute right-2 top-1 hidden items-center gap-0.5 rounded-md border border-border bg-[#141417] p-0.5 shadow-sm group-hover:flex">
          {onQuote ? (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              title="Reply"
              onClick={() => onQuote(message)}
            >
              <CornerUpLeft className="size-3.5" />
            </Button>
          ) : null}
          {onOpenThread ? (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              title="Reply in thread"
              onClick={() => onOpenThread(message)}
            >
              <MessageSquareText className="size-3.5" />
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
