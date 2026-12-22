/* eslint-disable @next/next/no-img-element */
"use client";

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type UIEvent,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAppDispatch } from "@/lib/redux/store";

import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, errorMessage, useDebouncedValue, usePageTitle, useSearchParamState } from "@/lib/api";
import { adminApi, rtkErrorMessage, useGetSupportChatsQuery, type SupportChatListArgs } from "@/lib/redux/api";
import type { SupportChatMessage, SupportChatRow, SupportChatThread } from "@/lib/types";
import { cn, formatBDT, initials } from "@/lib/utils";

/* ------------------------------------------------------------------ config */

const INBOX_POLL_MS = 10_000;
const THREAD_POLL_MS = 4_000;
const PAGE_SIZE = 30;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const GROUP_WINDOW_MS = 5 * 60 * 1000;
const TZ = "Asia/Dhaka";

/* ----------------------------------------------------------------- helpers */

const dayKeyFormat = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: true });
const dayLabelFormat = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortDateFormat = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" });

function dayKey(value: string | Date): string {
  return dayKeyFormat.format(typeof value === "string" ? new Date(value) : value);
}

function dayLabel(value: string): string {
  const key = dayKey(value);
  if (key === dayKey(new Date())) return "Today";
  if (key === dayKey(new Date(Date.now() - 86_400_000))) return "Yesterday";
  return dayLabelFormat.format(new Date(value));
}

function clockTime(value: string): string {
  return timeFormat.format(new Date(value));
}

function listTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  if (dayKey(d) === dayKey(new Date())) return timeFormat.format(d);
  if (dayKey(d) === dayKey(new Date(Date.now() - 86_400_000))) return "Yesterday";
  return shortDateFormat.format(d);
}

function displayName(row: { name: string | null; email: string }): string {
  return row.name?.trim() || row.email.split("@")[0] || row.email;
}

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "shrink-0 rounded-full bg-linear-to-br from-voltage-violet/70 to-voltage-violet/30 border border-voltage-violet/40 flex items-center justify-center font-label text-primary-text",
        size === "sm" ? "w-8 h-8 text-label-sm" : "w-10 h-10 text-label-md",
      )}
    >
      {initials(name) || "?"}
    </span>
  );
}

/* -------------------------------------------------------------------- page */

export function SupportClient() {
  usePageTitle("Support");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedUser = searchParams.get("user") ?? "";
  const unreadOnly = searchParams.get("unread") === "true";
  const [search, setSearch] = useSearchParamState("search");
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const [pages, setPages] = useState(1);
  const pageVisible = usePageVisible();
  const dispatch = useAppDispatch();

  const listArgs: SupportChatListArgs = useMemo(
    () => ({ search: debouncedSearch || undefined, unread: unreadOnly || undefined, page: 1, limit: PAGE_SIZE * pages }),
    [debouncedSearch, unreadOnly, pages],
  );

  const { data, error, isLoading, isFetching, refetch } = useGetSupportChatsQuery(listArgs, {
    pollingInterval: pageVisible ? INBOX_POLL_MS : 0,
    skipPollingIfUnfocused: true,
    refetchOnMountOrArgChange: true,
  });

  const chats = useMemo(() => data?.data ?? [], [data]);
  const total = data?.pagination.total ?? 0;
  const unreadChats = useMemo(() => chats.filter((c) => c.unread_count > 0).length, [chats]);

  useEffect(() => {
    setPages(1);
  }, [debouncedSearch, unreadOnly]);

  useEffect(() => {
    const handler = () => void refetch();
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [refetch]);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === "") params.delete(key);
        else params.set(key, value);
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const selectChat = useCallback((userId: string) => updateParams({ user: userId }), [updateParams]);

  const listArgsRef = useRef(listArgs);
  useEffect(() => {
    listArgsRef.current = listArgs;
  }, [listArgs]);

  /** Called by the open chat once the server has marked messages as seen. */
  const markRead = useCallback(
    (userId: string) => {
      dispatch(
        adminApi.util.updateQueryData("getSupportChats", listArgsRef.current, (draft) => {
          const row = draft.data.find((item) => item.user_id === userId);
          if (row) row.unread_count = 0;
        }),
      );
      dispatch(adminApi.util.invalidateTags(["Nav"]));
    },
    [dispatch],
  );

  const onMessageSent = useCallback(() => {
    dispatch(adminApi.util.invalidateTags([{ type: "Support", id: "LIST" }]));
  }, [dispatch]);

  const listError = error ? rtkErrorMessage(error, "Unable to load conversations.") : null;

  return (
    <div className="card overflow-hidden flex h-[calc(100dvh-112px)] lg:h-[calc(100dvh-128px)] min-h-[460px]">
      <aside
        className={cn(
          "flex-col w-full lg:w-[340px] xl:w-[380px] shrink-0 lg:border-r border-border min-h-0",
          selectedUser ? "hidden lg:flex" : "flex",
        )}
        aria-label="Conversations"
      >
        <div className="p-md border-b border-border flex flex-col gap-sm">
          <div className="flex items-center justify-between gap-sm">
            <h1 className="font-headline text-headline-sm text-primary-text">Support chats</h1>
            <button
              type="button"
              className="btn-icon w-8 h-8"
              onClick={() => void refetch()}
              aria-label="Refresh conversations"
              disabled={isFetching}
            >
              <Icon name="refresh" className={isFetching ? "animate-spin" : undefined} />
            </button>
          </div>
          <div className="relative">
            <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name or email…"
              className="input pl-9 rounded-full"
              aria-label="Search conversations"
            />
          </div>
          <div role="tablist" aria-label="Filter conversations" className="flex gap-xs">
            {[
              { key: false, label: "All" },
              { key: true, label: "Unread" },
            ].map((tab) => (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={unreadOnly === tab.key}
                onClick={() => updateParams({ unread: tab.key ? "true" : null })}
                className={cn(
                  "px-md py-[5px] rounded-full font-label text-label-md transition-colors cursor-pointer",
                  unreadOnly === tab.key
                    ? "bg-voltage-violet/20 text-voltage-violet"
                    : "text-secondary-text hover:bg-elevated-surface hover:text-primary-text",
                )}
              >
                {tab.label}
                {tab.key && unreadChats > 0 ? <span className="ml-xs tabular-nums">({unreadChats})</span> : null}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto min-h-0">
          {isLoading ? (
            <ul aria-busy="true">
              {Array.from({ length: 7 }).map((_, i) => (
                <li key={i} className="flex items-center gap-sm px-md py-sm">
                  <div className="skeleton w-10 h-10 rounded-full" />
                  <div className="flex-1 flex flex-col gap-xs">
                    <div className="skeleton h-3 w-1/2" />
                    <div className="skeleton h-3 w-3/4" />
                  </div>
                </li>
              ))}
            </ul>
          ) : listError && !data ? (
            <div className="p-md flex flex-col items-start gap-sm">
              <p className="font-body text-body-sm text-on-danger-container">{listError}</p>
              <button type="button" className="btn-secondary btn-sm" onClick={() => void refetch()}>
                Try again
              </button>
            </div>
          ) : chats.length === 0 ? (
            <EmptyState
              icon="chat"
              title={search ? "No conversations found" : unreadOnly ? "All caught up" : "No conversations yet"}
              description={
                search
                  ? "Try another name or email."
                  : unreadOnly
                    ? "There are no unread messages."
                    : "When customers message support, their chats appear here."
              }
            />
          ) : (
            <ul>
              {chats.map((chat) => (
                <ChatListItem key={chat.user_id} chat={chat} active={chat.user_id === selectedUser} onSelect={selectChat} />
              ))}
              {chats.length < total ? (
                <li className="p-sm">
                  <button
                    type="button"
                    className="btn-ghost btn-sm w-full justify-center"
                    onClick={() => setPages((p) => p + 1)}
                    disabled={isFetching}
                  >
                    {isFetching ? "Loading…" : "Load more"}
                  </button>
                </li>
              ) : null}
            </ul>
          )}
        </div>
      </aside>

      <section className={cn("flex-1 min-w-0 flex-col min-h-0", selectedUser ? "flex" : "hidden lg:flex")}>
        {selectedUser ? (
          <ChatPane
            key={selectedUser}
            userId={selectedUser}
            listRow={chats.find((c) => c.user_id === selectedUser) ?? null}
            pageVisible={pageVisible}
            onBack={() => updateParams({ user: null })}
            onSeen={markRead}
            onSent={onMessageSent}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <EmptyState icon="chat" title="Select a conversation" description="Choose a chat on the left to read and reply." />
          </div>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------ inbox row */

const ChatListItem = memo(function ChatListItem({
  chat,
  active,
  onSelect,
}: {
  chat: SupportChatRow;
  active: boolean;
  onSelect: (userId: string) => void;
}) {
  const name = displayName(chat);
  const unread = chat.unread_count > 0 && !active;
  const text = chat.last_message?.trim();
  const preview = text ? text : chat.last_message_has_image ? "Sent a photo" : "No messages yet";
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(chat.user_id)}
        aria-current={active ? "true" : undefined}
        className={cn(
          "w-full flex items-center gap-sm px-md py-sm text-left transition-colors cursor-pointer",
          active ? "bg-voltage-violet/15" : "hover:bg-elevated-surface",
        )}
      >
        <Avatar name={name} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-sm">
            <span className="truncate font-label text-label-md text-primary-text">{name}</span>
            <span className={cn("shrink-0 font-body text-body-sm tabular-nums", unread ? "text-voltage-violet" : "text-muted-text")}>
              {listTime(chat.last_message_at)}
            </span>
          </span>
          <span className="flex items-center justify-between gap-sm">
            <span className={cn("truncate font-body text-body-sm", unread ? "text-primary-text font-semibold" : "text-secondary-text")}>
              {chat.last_sender_role === "admin" ? "You: " : ""}
              {chat.last_message_has_image && text ? "📷 " : ""}
              {preview}
            </span>
            {unread ? (
              <span
                className="shrink-0 min-w-5 h-5 px-1.5 rounded-full bg-voltage-violet text-white font-label text-[11px] flex items-center justify-center tabular-nums"
                aria-label={`${chat.unread_count} unread`}
              >
                {chat.unread_count > 99 ? "99+" : chat.unread_count}
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </li>
  );
});

/* ---------------------------------------------------------------- thread */

interface PendingMessage {
  tempId: string;
  body: string;
  file: File | null;
  previewUrl: string | null;
  created_at: string;
  status: "sending" | "failed";
  error?: string;
}

type ThreadItem =
  | { kind: "day"; key: string; label: string }
  | { kind: "message"; key: string; message: SupportChatMessage; firstOfGroup: boolean; lastOfGroup: boolean }
  | { kind: "pending"; key: string; pending: PendingMessage };

function ChatPane({
  userId,
  listRow,
  pageVisible,
  onBack,
  onSeen,
  onSent,
}: {
  userId: string;
  listRow: SupportChatRow | null;
  pageVisible: boolean;
  onBack: () => void;
  onSeen: (userId: string) => void;
  onSent: () => void;
}) {
  const { toast } = useToast();
  const [customer, setCustomer] = useState<SupportChatThread["customer"] | null>(null);
  const [messages, setMessages] = useState<SupportChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [seenUntil, setSeenUntil] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<{ file: File; url: string } | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stickToBottom = useRef(true);
  const prependAnchor = useRef<{ height: number; top: number } | null>(null);
  const messagesRef = useRef<SupportChatMessage[]>([]);
  const objectUrls = useRef<Set<string>>(new Set());

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    const urls = objectUrls.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const releaseUrl = useCallback((url: string | null | undefined) => {
    if (!url) return;
    URL.revokeObjectURL(url);
    objectUrls.current.delete(url);
  }, []);

  const mergeMessages = useCallback((incoming: SupportChatMessage[], position: "append" | "prepend") => {
    if (incoming.length === 0) return;
    setMessages((prev) => {
      const byId = new Map(incoming.map((m) => [m.id, m]));
      const known = new Set(prev.map((m) => m.id));
      const updated = prev.map((m) => byId.get(m.id) ?? m);
      const fresh = incoming.filter((m) => !known.has(m.id));
      if (fresh.length === 0) return updated;
      return position === "append" ? [...updated, ...fresh] : [...fresh, ...updated];
    });
  }, []);

  /* initial load */
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    apiFetch<SupportChatThread>(`/admin/support/${encodeURIComponent(userId)}/messages`)
      .then((thread) => {
        if (cancelled) return;
        setCustomer(thread.customer);
        setMessages(thread.data ?? []);
        setHasMore(Boolean(thread.has_more));
        setSeenUntil(thread.seen_until);
        stickToBottom.current = true;
        onSeen(userId);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, reloadTick, onSeen]);

  /* poll for new messages while visible */
  useEffect(() => {
    if (loading || loadError || !pageVisible) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const list = messagesRef.current;
      const lastId = list.length ? list[list.length - 1].id : null;
      try {
        const thread = await apiFetch<SupportChatThread>(
          `/admin/support/${encodeURIComponent(userId)}/messages${lastId ? `?after=${encodeURIComponent(lastId)}` : ""}`,
        );
        if (cancelled) return;
        setSeenUntil(thread.seen_until);
        if (thread.data?.length) {
          mergeMessages(thread.data, "append");
          if (thread.data.some((m) => m.sender_role === "customer")) onSeen(userId);
        }
      } catch {
        // transient — next tick retries
      }
      if (!cancelled) timer = setTimeout(tick, THREAD_POLL_MS);
    };
    timer = setTimeout(tick, THREAD_POLL_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userId, loading, loadError, pageVisible, mergeMessages, onSeen]);

  /* keep scroll pinned to bottom, or anchored when older messages are prepended */
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (prependAnchor.current) {
      const { height, top } = prependAnchor.current;
      el.scrollTop = el.scrollHeight - height + top;
      prependAnchor.current = null;
      return;
    }
    if (stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, pending, loading]);

  const loadOlder = useCallback(async () => {
    const el = scrollRef.current;
    const first = messagesRef.current[0];
    if (!el || !first || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const thread = await apiFetch<SupportChatThread>(
        `/admin/support/${encodeURIComponent(userId)}/messages?before=${encodeURIComponent(first.id)}`,
      );
      prependAnchor.current = { height: el.scrollHeight, top: el.scrollTop };
      mergeMessages(thread.data ?? [], "prepend");
      setHasMore(Boolean(thread.has_more));
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setLoadingOlder(false);
    }
  }, [hasMore, loadingOlder, mergeMessages, toast, userId]);

  function onScroll(event: UIEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (el.scrollTop < 60 && hasMore && !loadingOlder) void loadOlder();
  }

  /* sending */
  const send = useCallback(
    async (item: PendingMessage) => {
      setPending((prev) => prev.map((p) => (p.tempId === item.tempId ? { ...p, status: "sending", error: undefined } : p)));
      const url = `/admin/support/${encodeURIComponent(userId)}/messages`;
      try {
        let message: SupportChatMessage;
        if (item.file) {
          const form = new FormData();
          form.append("image", item.file);
          if (item.body) form.append("body", item.body);
          message = await apiFetch<SupportChatMessage>(url, { method: "POST", body: form });
        } else {
          message = await apiFetch<SupportChatMessage>(url, { method: "POST", json: { body: item.body } });
        }
        stickToBottom.current = true;
        setPending((prev) => prev.filter((p) => p.tempId !== item.tempId));
        releaseUrl(item.previewUrl);
        mergeMessages([message], "append");
        onSent();
      } catch (err) {
        setPending((prev) =>
          prev.map((p) => (p.tempId === item.tempId ? { ...p, status: "failed", error: errorMessage(err) } : p)),
        );
      }
    },
    [mergeMessages, onSent, releaseUrl, userId],
  );

  function submit() {
    const body = draft.trim();
    if (!body && !attachment) return;
    if (body.length > 4000) {
      toast("Messages can be at most 4000 characters.", "error");
      return;
    }
    const item: PendingMessage = {
      tempId: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      body,
      file: attachment?.file ?? null,
      previewUrl: attachment?.url ?? null,
      created_at: new Date().toISOString(),
      status: "sending",
    };
    setPending((prev) => [...prev, item]);
    setDraft("");
    setAttachment(null);
    stickToBottom.current = true;
    if (fileRef.current) fileRef.current.value = "";
    if (textareaRef.current) textareaRef.current.style.height = "";
    textareaRef.current?.focus();
    void send(item);
  }

  function discardPending(item: PendingMessage) {
    setPending((prev) => prev.filter((p) => p.tempId !== item.tempId));
    releaseUrl(item.previewUrl);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  function onDraftChange(event: ChangeEvent<HTMLTextAreaElement>) {
    setDraft(event.target.value);
    const el = event.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  function onPickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      toast("Only JPG, PNG, WebP or GIF images can be sent.", "error");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast("Images must be 4 MB or smaller.", "error");
      event.target.value = "";
      return;
    }
    if (attachment) releaseUrl(attachment.url);
    const url = URL.createObjectURL(file);
    objectUrls.current.add(url);
    setAttachment({ file, url });
    textareaRef.current?.focus();
  }

  function removeAttachment() {
    if (attachment) releaseUrl(attachment.url);
    setAttachment(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  /* render list with day separators + sender grouping */
  const items = useMemo<ThreadItem[]>(() => {
    const out: ThreadItem[] = [];
    let lastDay = "";
    messages.forEach((message, index) => {
      const day = dayKey(message.created_at);
      if (day !== lastDay) {
        out.push({ kind: "day", key: `day-${day}`, label: dayLabel(message.created_at) });
        lastDay = day;
      }
      const prev = messages[index - 1];
      const next = messages[index + 1];
      const t = new Date(message.created_at).getTime();
      const firstOfGroup =
        !prev ||
        prev.sender_role !== message.sender_role ||
        dayKey(prev.created_at) !== day ||
        t - new Date(prev.created_at).getTime() > GROUP_WINDOW_MS;
      const lastOfGroup =
        !next ||
        next.sender_role !== message.sender_role ||
        dayKey(next.created_at) !== day ||
        new Date(next.created_at).getTime() - t > GROUP_WINDOW_MS;
      out.push({ kind: "message", key: message.id, message, firstOfGroup, lastOfGroup });
    });
    pending.forEach((p) => {
      const day = dayKey(p.created_at);
      if (day !== lastDay) {
        out.push({ kind: "day", key: `day-${day}`, label: dayLabel(p.created_at) });
        lastDay = day;
      }
      out.push({ kind: "pending", key: p.tempId, pending: p });
    });
    return out;
  }, [messages, pending]);

  const lastAdmin = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].sender_role === "admin") return messages[i];
    }
    return null;
  }, [messages]);
  const lastAdminSeen = Boolean(
    lastAdmin &&
      ((seenUntil && new Date(lastAdmin.created_at).getTime() <= new Date(seenUntil).getTime()) || lastAdmin.seen_at),
  );

  const header = customer ?? (listRow ? { id: listRow.user_id, name: listRow.name, email: listRow.email } : null);
  const name = header ? displayName(header) : "Customer";
  const disabled = loading || Boolean(loadError);

  return (
    <>
      <header className="flex items-center gap-sm px-md h-16 border-b border-border shrink-0">
        <button type="button" className="btn-icon w-9 h-9 lg:hidden" onClick={onBack} aria-label="Back to conversations">
          <Icon name="arrow_back" />
        </button>
        {header ? <Avatar name={name} /> : <div className="skeleton w-10 h-10 rounded-full" />}
        <div className="min-w-0 flex-1">
          {header ? (
            <>
              <p className="truncate font-title text-title-md text-primary-text">{name}</p>
              <p className="truncate font-body text-body-sm text-secondary-text">{header.email}</p>
            </>
          ) : (
            <div className="flex flex-col gap-xs">
              <div className="skeleton h-3 w-32" />
              <div className="skeleton h-3 w-44" />
            </div>
          )}
        </div>
        <Link href={`/customers/${encodeURIComponent(userId)}`} className="btn-ghost btn-sm shrink-0">
          <Icon name="person" />
          <span className="hidden sm:inline">Profile</span>
        </Link>
      </header>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex-1 min-h-0 overflow-y-auto px-sm sm:px-md py-md bg-midnight-ink/60"
        role="log"
        aria-live="polite"
        aria-label={`Conversation with ${name}`}
      >
        {loading ? (
          <div className="flex flex-col gap-sm" aria-busy="true">
            {[60, 40, 70, 35, 55].map((w, i) => (
              <div key={i} className={cn("flex", i % 2 ? "justify-end" : "justify-start")}>
                <div className="skeleton h-9 rounded-2xl" style={{ width: `${w}%` }} />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="h-full flex flex-col items-center justify-center gap-sm text-center">
            <p className="font-body text-body-sm text-on-danger-container max-w-[360px]">{loadError}</p>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setReloadTick((t) => t + 1)}>
              <Icon name="refresh" />
              Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <EmptyState icon="chat" title="No messages yet" description={`Send ${name} a message to start the conversation.`} />
          </div>
        ) : (
          <div className="flex flex-col">
            {hasMore ? (
              <div className="flex justify-center pb-sm">
                <button type="button" className="btn-ghost btn-sm" onClick={() => void loadOlder()} disabled={loadingOlder}>
                  {loadingOlder ? "Loading…" : "Load older messages"}
                </button>
              </div>
            ) : (
              <p className="text-center font-body text-body-sm text-muted-text pb-md">Start of conversation</p>
            )}
            {items.map((item) => {
              if (item.kind === "day") {
                return (
                  <div key={item.key} className="flex items-center gap-sm my-md" role="separator">
                    <span className="flex-1 h-px bg-border" />
                    <span className="font-label text-label-sm text-secondary-text">{item.label}</span>
                    <span className="flex-1 h-px bg-border" />
                  </div>
                );
              }
              if (item.kind === "pending") {
                return (
                  <PendingBubble
                    key={item.key}
                    pending={item.pending}
                    onRetry={() => void send(item.pending)}
                    onDiscard={() => discardPending(item.pending)}
                  />
                );
              }
              return (
                <MessageBubble
                  key={item.key}
                  message={item.message}
                  firstOfGroup={item.firstOfGroup}
                  lastOfGroup={item.lastOfGroup}
                  customerName={name}
                  seen={item.message.id === lastAdmin?.id && lastAdminSeen && pending.length === 0}
                  onOpenImage={setLightbox}
                />
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-border p-sm sm:p-md shrink-0 bg-surface">
        {attachment ? (
          <div className="mb-sm inline-flex relative">
            <img src={attachment.url} alt="Attachment preview" className="h-20 w-20 rounded object-cover border border-border" />
            <button
              type="button"
              onClick={removeAttachment}
              className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-elevated-surface border border-border flex items-center justify-center text-secondary-text hover:text-primary-text cursor-pointer"
              aria-label="Remove attached photo"
            >
              <Icon name="close" />
            </button>
          </div>
        ) : null}
        <div className="flex items-end gap-sm">
          <input
            ref={fileRef}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            className="sr-only"
            onChange={onPickFile}
            tabIndex={-1}
            aria-hidden="true"
          />
          <button
            type="button"
            className="btn-icon w-10 h-10 shrink-0"
            onClick={() => fileRef.current?.click()}
            aria-label="Attach a photo"
            title="Attach a photo (max 4 MB)"
            disabled={disabled}
          >
            <Icon name="image" />
          </button>
          <label htmlFor="support-composer" className="sr-only">
            Message
          </label>
          <textarea
            id="support-composer"
            ref={textareaRef}
            rows={1}
            value={draft}
            onChange={onDraftChange}
            onKeyDown={onKeyDown}
            placeholder={`Message ${name}…`}
            maxLength={4000}
            disabled={disabled}
            className="textarea min-h-10 max-h-40 py-[9px] resize-none flex-1 rounded-2xl"
          />
          <button
            type="button"
            className="btn-primary w-10 h-10 p-0 justify-center shrink-0 rounded-full"
            onClick={submit}
            disabled={(!draft.trim() && !attachment) || disabled}
            aria-label="Send message"
          >
            <Icon name="send" />
          </button>
        </div>
        <p className="mt-xs font-body text-[11px] text-muted-text hidden sm:block">Enter to send · Shift + Enter for a new line</p>
      </div>

      {lightbox ? <Lightbox src={lightbox} onClose={() => setLightbox(null)} /> : null}
    </>
  );
}

/* --------------------------------------------------------------- bubbles */

function OrderChip({ order }: { order: NonNullable<SupportChatMessage["order"]> }) {
  return (
    <Link
      href={`/orders/${encodeURIComponent(order.id)}`}
      className="mt-xs flex items-center gap-sm rounded-lg border border-border bg-midnight-ink/70 px-sm py-xs hover:border-voltage-violet transition-colors max-w-full"
    >
      <Icon name="shopping_bag" className="text-voltage-violet shrink-0" />
      <span className="min-w-0">
        <span className="block font-mono text-mono-sm text-acid-lime truncate">{order.order_number}</span>
        <span className="block font-body text-body-sm text-secondary-text truncate">
          {order.product_name} · {formatBDT(Number(order.amount) || 0)} · {order.status}
        </span>
      </span>
      <Icon name="chevron_right" className="ml-auto text-secondary-text shrink-0" />
    </Link>
  );
}

const MessageBubble = memo(function MessageBubble({
  message,
  firstOfGroup,
  lastOfGroup,
  customerName,
  seen,
  onOpenImage,
}: {
  message: SupportChatMessage;
  firstOfGroup: boolean;
  lastOfGroup: boolean;
  customerName: string;
  seen: boolean;
  onOpenImage: (src: string) => void;
}) {
  const mine = message.sender_role === "admin";
  const hasText = Boolean(message.body?.trim());
  return (
    <div className={cn("flex items-end gap-xs", mine ? "justify-end" : "justify-start", firstOfGroup ? "mt-sm" : "mt-[2px]")}>
      {!mine ? <span className="w-8 shrink-0">{lastOfGroup ? <Avatar name={customerName} size="sm" /> : null}</span> : null}
      <div className={cn("flex flex-col max-w-[78%] sm:max-w-[65%] min-w-0", mine ? "items-end" : "items-start")}>
        {message.has_image ? (
          message.image_url ? (
            <button
              type="button"
              onClick={() => onOpenImage(message.image_url as string)}
              className="block overflow-hidden rounded-2xl border border-border cursor-zoom-in mb-[2px]"
              aria-label="Open photo"
            >
              <img src={message.image_url} alt="Photo in chat" loading="lazy" className="max-h-64 max-w-full object-cover" />
            </button>
          ) : (
            <span className="mb-[2px] rounded-2xl border border-border px-md py-sm font-body text-body-sm text-secondary-text">
              Photo unavailable
            </span>
          )
        ) : null}
        {hasText ? (
          <div
            className={cn(
              "px-md py-[7px] font-body text-body-md whitespace-pre-wrap break-words max-w-full rounded-2xl",
              mine ? "bg-voltage-violet text-white" : "bg-elevated-surface text-primary-text",
              mine
                ? cn(!firstOfGroup && "rounded-tr-md", !lastOfGroup && "rounded-br-md")
                : cn(!firstOfGroup && "rounded-tl-md", !lastOfGroup && "rounded-bl-md"),
            )}
          >
            {message.body}
          </div>
        ) : null}
        {message.order ? <OrderChip order={message.order} /> : null}
        {lastOfGroup || seen ? (
          <span className="mt-[3px] px-xs font-body text-[11px] text-muted-text tabular-nums">
            {lastOfGroup ? clockTime(message.created_at) : null}
            {seen ? <span className={cn("text-acid-lime", lastOfGroup && "ml-xs")}>{lastOfGroup ? "· " : ""}Seen</span> : null}
          </span>
        ) : null}
      </div>
    </div>
  );
});

function PendingBubble({
  pending,
  onRetry,
  onDiscard,
}: {
  pending: PendingMessage;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  const failed = pending.status === "failed";
  return (
    <div className="flex justify-end mt-sm">
      <div className="flex flex-col items-end max-w-[78%] sm:max-w-[65%]">
        {pending.previewUrl ? (
          <img
            src={pending.previewUrl}
            alt="Photo being sent"
            className={cn("max-h-64 max-w-full rounded-2xl border border-border object-cover mb-[2px]", !failed && "opacity-70")}
          />
        ) : null}
        {pending.body ? (
          <div
            className={cn(
              "px-md py-[7px] rounded-2xl font-body text-body-md whitespace-pre-wrap break-words",
              failed ? "bg-danger-container text-on-danger-container border border-danger/40" : "bg-voltage-violet/70 text-white",
            )}
          >
            {pending.body}
          </div>
        ) : null}
        {failed ? (
          <span className="mt-[3px] flex flex-wrap justify-end items-center gap-sm font-body text-[11px] text-danger" role="alert">
            <span>{pending.error ? `Not sent: ${pending.error}` : "Not sent"}</span>
            <button type="button" className="underline cursor-pointer" onClick={onRetry}>
              Retry
            </button>
            <button type="button" className="underline cursor-pointer text-secondary-text" onClick={onDiscard}>
              Delete
            </button>
          </span>
        ) : (
          <span className="mt-[3px] font-body text-[11px] text-muted-text">Sending…</span>
        )}
      </div>
    </div>
  );
}

function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[70] bg-midnight-ink/90 backdrop-blur-sm flex items-center justify-center p-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Photo"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <img src={src} alt="Full size chat photo" className="max-h-[90vh] max-w-[92vw] rounded-md shadow-2xl object-contain" />
      <div className="absolute top-md right-md flex gap-sm">
        <a href={src} target="_blank" rel="noreferrer" className="btn-icon bg-elevated-surface" aria-label="Open photo in new tab">
          <Icon name="open_in_new" />
        </a>
        <button type="button" className="btn-icon bg-elevated-surface" onClick={onClose} aria-label="Close photo">
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}
