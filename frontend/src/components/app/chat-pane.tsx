"use client";

import { Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { StreamChat, type Channel as StreamChannelInstance } from "stream-chat";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useStreamToken } from "@/hooks/use-synora-api";

interface ChatMessage {
  id: string;
  text: string;
  createdAt: string;
  userId: string;
  userName: string;
}

interface ChatPaneProps {
  channelId: string;
  channelName: string;
  canSend: boolean;
  onJoinChannel?: () => void;
  isJoining?: boolean;
}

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

const toIsoDate = (raw: unknown): string => {
  if (typeof raw === "number") {
    const ms = raw > 1e15 ? raw / 1e6 : raw > 1e12 ? raw : raw * 1000;
    return new Date(ms).toISOString();
  }
  if (typeof raw === "string") return raw;
  if (raw instanceof Date) return raw.toISOString();
  return new Date().toISOString();
};

const mapMessage = (raw: {
  id?: string;
  text?: string;
  created_at?: unknown;
  user?: { id?: string; name?: string } | null;
}): ChatMessage => ({
  id: raw.id ?? crypto.randomUUID(),
  text: raw.text ?? "",
  createdAt: toIsoDate(raw.created_at),
  userId: raw.user?.id ?? "",
  userName: raw.user?.name ?? raw.user?.id ?? "User",
});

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
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const loading = Boolean(streamAuth && canSend) && loadedChannelId !== channelId;

  const channelRef = useRef<StreamChannelInstance | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!streamAuth || !canSend) {
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const init = async () => {
      setError(null);
      setMessages([]);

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

        channelRef.current = streamChannel;
        const initial = (state.messages ?? [])
          .filter((m) => !m.deleted_at)
          .map((m) => mapMessage(m));
        setMessages(initial);

        const subscription = streamChannel.on((event) => {
          if (event.type === "message.new" && event.message) {
            const incoming = mapMessage(event.message);
            setMessages((prev) =>
              prev.some((item) => item.id === incoming.id)
                ? prev
                : [...prev, incoming],
            );
          } else if (event.type === "message.deleted" && event.message?.id) {
            const deletedId = event.message.id;
            setMessages((prev) => prev.filter((item) => item.id !== deletedId));
          } else if (event.type === "message.updated" && event.message?.id) {
            const updated = mapMessage(event.message);
            setMessages((prev) =>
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

  const handleSend = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !channelRef.current || sending) return;

    setSending(true);
    setDraft("");

    try {
      await channelRef.current.sendMessage({ message: { text } });
    } catch (err) {
      setDraft(text);
      setError(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSending(false);
    }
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
    <div className="flex min-h-0 flex-1 flex-col">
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
          <div className="space-y-4">
            {messages.map((message) => (
              <div key={message.id} className="flex items-start gap-3">
                <Avatar className="mt-0.5 size-8">
                  <AvatarFallback className="bg-secondary text-xs">
                    {getInitials(message.userName)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-medium">
                      {message.userName}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {formatTime(message.createdAt)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm text-zinc-200">
                    {message.text}
                  </p>
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="border-t border-border bg-[#0b0b0d] p-3"
      >
        <div className="flex items-center gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message #${channelName}`}
            disabled={loading || sending}
            className="bg-muted/50"
          />
          <Button
            type="submit"
            size="icon"
            disabled={loading || sending || !draft.trim()}
          >
            <Send className="size-4" />
          </Button>
        </div>
      </form>
    </div>
  );
}
