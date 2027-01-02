"use client";

import { CornerUpLeft, FileText, Paperclip, Send, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatFileSize, type ChatMessage } from "./message-item";

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;

interface ChatComposerProps {
  placeholder: string;
  disabled?: boolean;
  quotedMessage?: ChatMessage | null;
  onCancelQuote?: () => void;
  onSend: (payload: { text: string; files: File[] }) => Promise<void>;
}

export function ChatComposer({
  placeholder,
  disabled = false,
  quotedMessage,
  onCancelQuote,
  onSend,
}: ChatComposerProps) {
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const previews = useMemo(
    () =>
      files.map((file) => ({
        file,
        url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      })),
    [files],
  );

  useEffect(() => {
    return () => {
      for (const item of previews) {
        if (item.url) URL.revokeObjectURL(item.url);
      }
    };
  }, [previews]);

  const handleFilesSelected = (selected: FileList | null) => {
    if (!selected) return;
    setLocalError(null);

    const next: File[] = [];
    for (const file of Array.from(selected)) {
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setLocalError(`${file.name} exceeds 20 MB`);
        continue;
      }
      next.push(file);
    }

    if (next.length > 0) {
      setFiles((prev) => [...prev, ...next]);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if ((!text && files.length === 0) || disabled || submitting) return;

    setSubmitting(true);
    setLocalError(null);
    const pendingFiles = files;

    setDraft("");
    setFiles([]);

    try {
      await onSend({ text, files: pendingFiles });
    } catch (err) {
      setDraft(text);
      setFiles(pendingFiles);
      setLocalError(
        err instanceof Error ? err.message : "Failed to send message",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-border bg-[#0b0b0d] p-3"
    >
      {quotedMessage ? (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-xs">
          <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
            <CornerUpLeft className="size-3.5 shrink-0" />
            <span className="shrink-0 font-medium text-zinc-200">
              {quotedMessage.userName}
            </span>
            <span className="truncate">
              {quotedMessage.text || "Attachment"}
            </span>
          </div>
          {onCancelQuote ? (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              onClick={onCancelQuote}
            >
              <X className="size-3" />
            </Button>
          ) : null}
        </div>
      ) : null}

      {previews.length > 0 ? (
        <div className="mb-2 flex flex-wrap gap-2">
          {previews.map((item, idx) => (
            <div
              key={`${item.file.name}-${idx}`}
              className="relative flex items-center gap-2 rounded-md border border-border bg-muted/50 px-2 py-1.5 pr-7 text-xs"
            >
              {item.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.url}
                  alt={item.file.name}
                  className="size-8 rounded object-cover"
                />
              ) : (
                <FileText className="size-4 shrink-0 text-muted-foreground" />
              )}
              <div className="min-w-0 max-w-40">
                <p className="truncate font-medium">{item.file.name}</p>
                <p className="text-[10px] text-muted-foreground">
                  {formatFileSize(item.file.size)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeFile(idx)}
                className="absolute right-1 top-1 rounded p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {localError ? (
        <p className="mb-2 text-xs text-destructive">{localError}</p>
      ) : null}

      <div className="flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => handleFilesSelected(e.target.files)}
        />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          title="Attach file"
          disabled={disabled || submitting}
          onClick={() => fileInputRef.current?.click()}
        >
          <Paperclip className="size-4" />
        </Button>
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={submitting ? "Sending..." : placeholder}
          disabled={disabled || submitting}
          className="bg-muted/50"
        />
        <Button
          type="submit"
          size="icon"
          disabled={disabled || submitting || (!draft.trim() && files.length === 0)}
        >
          <Send className="size-4" />
        </Button>
      </div>
    </form>
  );
}
