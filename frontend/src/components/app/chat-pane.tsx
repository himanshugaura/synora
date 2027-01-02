"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  StreamChat,
  type Attachment,
  type Channel as StreamChannelInstance,
} from "stream-chat";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStreamToken } from "@/hooks/use-synora-api";
import { ChatComposer } from "./chat-composer";
import {
  MessageItem,
  type ChatAttachment,
  type ChatMessage,
} from "./message-item";

interface ChatPaneProps {
  channelId: string;
  channelName: string;
  canSend: boolean;
  onJoinChannel?: () => void;
  isJoining?: boolean;
}

const toIsoDate = (raw: unknown): string => {
  if (typeof raw === "number") {
    const ms = raw > 1e15 ? raw / 1e6 : raw > 1e12 ? raw : raw * 1000;
    return new Date(ms).toISOString();
  }
  if (typeof raw === "string") return raw;
  if (raw instanceof Date) return raw.toISOString();
  return new Date().toISOString();
};

const mapAttachments = (raw: unknown): ChatAttachment[] => {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item): ChatAttachment | null => {
      if (!item || typeof item !== "object") return null;
      const att = item as {
        type?: string;
        image_url?: string;
        asset_url?: string;
        thumb_url?: string;
        title?: string;
        custom?: Record<string, unknown>;
      };

      const isImage = att.type === "image" || Boolean(att.image_url);
      const url = isImage ? att.image_url ?? att.asset_url : att.asset_url;
      if (!url) return null;

      const fileSize =
        typeof att.custom?.file_size === "number"
          ? att.custom.file_size
          : undefined;

      return {
        type: isImage ? "image" : "file",
        url,
        thumbUrl: att.thumb_url,
        title: att.title ?? (isImage ? "Image" : "File"),
        fileSize,
      };
    })
    .filter((item): item is ChatAttachment => item !== null);
};

interface RawStreamMessage {
  id?: string;
  text?: string;
  created_at?: unknown;
  parent_id?: string;
  reply_count?: number;
  attachments?: unknown;
  user?: { id?: string; name?: string } | null;
  quoted_message?: {
    id?: string;
    text?: string;
    user?: { id?: string; name?: string } | null;
  } | null;
}

const mapMessage = (raw: RawStreamMessage): ChatMessage => ({
  id: raw.id ?? crypto.randomUUID(),
  text: raw.text ?? "",
  createdAt: toIsoDate(raw.created_at),
  userId: raw.user?.id ?? "",
  userName: raw.user?.name ?? raw.user?.id ?? "User",
  parentId: raw.parent_id,
  replyCount: raw.reply_count ?? 0,
  attachments: mapAttachments(raw.attachments),
  quotedMessage: raw.quoted_message?.id
    ? {
        id: raw.quoted_message.id,
        userName:
          raw.quoted_message.user?.name ??
          raw.quoted_message.user?.id ??
          "User",
        text: raw.quoted_message.text ?? "",
      }
    : undefined,
});

const uploadFiles = async (
  streamChannel: StreamChannelInstance,
  files: File[],
): Promise<Attachment[]> => {
  const uploaded: Attachment[] = [];

  for (const file of files) {
    if (file.type.startsWith("image/")) {
      const res = await streamChannel.uploadImage({ file });
      if (res.file) {
        uploaded.push({
          type: "image",
          image_url: res.file,
          thumb_url: res.thumb_url,
          title: file.name,
          custom: { mime_type: file.type, file_size: file.size },
        });
      }
    } else {
      const res = await streamChannel.uploadFile({ file });
      if (res.file) {
        uploaded.push({
          type: "file",
          asset_url: res.file,
          thumb_url: res.thumb_url,
          title: file.name,
          custom: { mime_type: file.type, file_size: file.size },
        });
      }
    }
  }

  return uploaded;
};

export function ChatPane({
  channelId,
  channelName,
  canSend,
  onJoinChannel,
  isJoining,
}: ChatPaneProps) {
  const { data: streamAuth } = useStreamToken();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadedChannelId, setLoadedChannelId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quotedMessage, setQuotedMessage] = useState<ChatMessage | null>(null);
  const [activeThread, setActiveThread] = useState<ChatMessage | null>(null);
  const [threadReplies, setThreadReplies] = useState<ChatMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);

  const loading =
    Boolean(streamAuth && canSend) && loadedChannelId !== channelId;

  const clientRef = useRef<StreamChat | null>(null);
  const channelRef = useRef<StreamChannelInstance | null>(null);
  const activeThreadIdRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const threadBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeThreadIdRef.current = activeThread?.id ?? null;
  }, [activeThread]);

  useEffect(() => {
    if (!streamAuth || !canSend) {
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const init = async () => {
      setError(null);
      setMessages([]);
      setQuotedMessage(null);
      setActiveThread(null);
      setThreadReplies([]);

      try {
        const client = StreamChat.getInstance(streamAuth.apiKey);

        if (client.userID !== streamAuth.user.id) {
          if (client.userID) {
            await client.disconnectUser();
          }
          await client.connectUser(
            { id: streamAuth.user.id, name: streamAuth.user.name },
            streamAuth.token,
          );
        }

        const streamChannel = client.channel("messaging", channelId);
        const state = await streamChannel.query({ state: true });
        await streamChannel.watch();

        if (cancelled) return;

        clientRef.current = client;
        channelRef.current = streamChannel;

        const initial = (state.messages ?? [])
          .filter((m) => !m.deleted_at && !m.parent_id)
          .map((m) => mapMessage(m));
        setMessages(initial);

        const subscription = streamChannel.on((event) => {
          if (event.type === "message.new" && event.message) {
            const incoming = mapMessage(event.message);

            if (incoming.parentId) {
              setMessages((prev) =>
                prev.map((item) =>
                  item.id === incoming.parentId
                    ? { ...item, replyCount: item.replyCount + 1 }
                    : item,
                ),
              );

              if (activeThreadIdRef.current === incoming.parentId) {
                setThreadReplies((prev) =>
                  prev.some((item) => item.id === incoming.id)
                    ? prev
                    : [...prev, incoming],
                );
              }
            } else {
              setMessages((prev) =>
                prev.some((item) => item.id === incoming.id)
                  ? prev
                  : [...prev, incoming],
              );
            }
          } else if (event.type === "message.deleted" && event.message?.id) {
            const deletedId = event.message.id;
            setMessages((prev) => prev.filter((item) => item.id !== deletedId));
            setThreadReplies((prev) =>
              prev.filter((item) => item.id !== deletedId),
            );
          } else if (event.type === "message.updated" && event.message?.id) {
            const updated = mapMessage(event.message);
            setMessages((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item)),
            );
            setThreadReplies((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item)),
            );
          }
        });

        unsubscribe = subscription.unsubscribe;
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load messages",
          );
        }
      } finally {
        if (!cancelled) setLoadedChannelId(channelId);
      }
    };

    void init();

    return () => {
      cancelled = true;
      unsubscribe?.();
      channelRef.current = null;
    };
  }, [channelId, canSend, streamAuth]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    threadBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [threadReplies.length]);

  const openThread = useCallback(async (message: ChatMessage) => {
    const client = clientRef.current;
    if (!client) return;

    setActiveThread(message);
    setThreadReplies([]);
    setThreadLoading(true);

    try {
      const res = await client.getReplies({ parent_id: message.id }, { limit: 100 });
      const replies = (res.messages ?? [])
        .filter((m) => !m.deleted_at)
        .map((m) => mapMessage(m));
      setThreadReplies(replies);
    } catch {
      setThreadReplies([]);
    } finally {
      setThreadLoading(false);
    }
  }, []);

  const handleSendMain = async ({
    text,
    files,
  }: {
    text: string;
    files: File[];
  }) => {
    const streamChannel = channelRef.current;
    if (!streamChannel) return;

    const attachments =
      files.length > 0 ? await uploadFiles(streamChannel, files) : [];

    await streamChannel.sendMessage({
      message: {
        ...(text ? { text } : {}),
        ...(attachments.length > 0 ? { attachments } : {}),
        ...(quotedMessage ? { quoted_message_id: quotedMessage.id } : {}),
      },
    });

    setQuotedMessage(null);
  };

  const handleSendReply = async ({
    text,
    files,
  }: {
    text: string;
    files: File[];
  }) => {
    const streamChannel = channelRef.current;
    if (!streamChannel || !activeThread) return;

    const attachments =
      files.length > 0 ? await uploadFiles(streamChannel, files) : [];

    await streamChannel.sendMessage({
      message: {
        parent_id: activeThread.id,
        ...(text ? { text } : {}),
        ...(attachments.length > 0 ? { attachments } : {}),
      },
    });
  };

  if (!canSend) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm text-muted-foreground">#{channelName}</p>
        {onJoinChannel ? (
          <Button size="sm" disabled={isJoining} onClick={onJoinChannel}>
            {isJoining ? "Joining..." : "Join channel"}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1">
      {/* Main channel stream */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="space-y-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-start gap-3">
                  <Skeleton className="size-8 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-28" />
                    <Skeleton className="h-3.5 w-64" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="flex h-full items-center justify-center">
              <p className="text-xs text-destructive">{error}</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <p className="text-sm text-muted-foreground">No messages yet</p>
            </div>
          ) : (
            <div className="space-y-2">
              {messages.map((message) => (
                <MessageItem
                  key={message.id}
                  message={message}
                  onQuote={setQuotedMessage}
                  onOpenThread={openThread}
                />
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <ChatComposer
          placeholder={`Message #${channelName}`}
          disabled={loading}
          quotedMessage={quotedMessage}
          onCancelQuote={() => setQuotedMessage(null)}
          onSend={handleSendMain}
        />
      </div>

      {/* Thread panel */}
      {activeThread ? (
        <aside className="flex w-80 shrink-0 flex-col border-l border-border bg-[#0c0c0e]">
          <div className="flex h-12 items-center justify-between border-b border-border px-4">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Thread
            </span>
            <Button
              size="icon-xs"
              variant="ghost"
              onClick={() => {
                setActiveThread(null);
                setThreadReplies([]);
              }}
            >
              <X className="size-3.5" />
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3">
            <MessageItem message={activeThread} isThreadView />

            <div className="my-3 flex items-center gap-2">
              <div className="h-px flex-1 bg-border" />
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                {threadReplies.length}{" "}
                {threadReplies.length === 1 ? "reply" : "replies"}
              </span>
              <div className="h-px flex-1 bg-border" />
            </div>

            {threadLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full rounded-md" />
                <Skeleton className="h-10 w-3/4 rounded-md" />
              </div>
            ) : (
              <div className="space-y-2">
                {threadReplies.map((reply) => (
                  <MessageItem key={reply.id} message={reply} isThreadView />
                ))}
                <div ref={threadBottomRef} />
              </div>
            )}
          </div>

          <ChatComposer
            placeholder="Reply..."
            disabled={threadLoading}
            onSend={handleSendReply}
          />
        </aside>
      ) : null}
    </div>
  );
}
