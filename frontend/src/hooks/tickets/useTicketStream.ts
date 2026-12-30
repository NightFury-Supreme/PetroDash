"use client";

import { useEffect, useRef } from "react";
import { API_BASE, getToken } from "@/components/tickets/utils";
import type {
  TicketAssignee,
  TicketStreamEvent,
  TicketUpdateData,
  UseTicketStreamOptions,
} from "./ticketStreamTypes";

export type { TicketAssignee, TicketStreamEvent, TicketUpdateData, UseTicketStreamOptions };

interface StreamInstance {
  ticketId: string;
  subscribers: Set<UseTicketStreamOptions>;
  abortController: AbortController | null;
  reader: ReadableStreamDefaultReader<Uint8Array> | null;
  reconnectTimeout: ReturnType<typeof setTimeout> | null;
  teardownTimeout: ReturnType<typeof setTimeout> | null;
  reconnectDelay: number;
  isActive: boolean;
  pausedWhileHidden: boolean;
}

const activeStreams = new Map<string, StreamInstance>();

function isTabHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

function notifySubscribers(instance: StreamInstance, fn: (sub: UseTicketStreamOptions) => void) {
  instance.subscribers.forEach((sub) => {
    try {
      fn(sub);
    } catch (err) {
      console.error("Ticket stream subscriber error:", err);
    }
  });
}

function getOrCreateStream(ticketId: string): StreamInstance {
  let instance = activeStreams.get(ticketId);
  if (!instance) {
    instance = {
      ticketId,
      subscribers: new Set(),
      abortController: null,
      reader: null,
      reconnectTimeout: null,
      teardownTimeout: null,
      reconnectDelay: 2000,
      isActive: false,
      pausedWhileHidden: false,
    };
    activeStreams.set(ticketId, instance);
  }
  return instance;
}

function pauseStream(instance: StreamInstance) {
  instance.isActive = false;
  if (instance.reconnectTimeout) {
    clearTimeout(instance.reconnectTimeout);
    instance.reconnectTimeout = null;
  }
  if (instance.reader) {
    void instance.reader.cancel().catch((err) => {
      console.warn("Failed to cancel ticket stream reader:", err);
    });
    instance.reader = null;
  }
  if (instance.abortController) {
    instance.abortController.abort();
    instance.abortController = null;
  }
}

function scheduleStreamReconnect(instance: StreamInstance) {
  if (instance.subscribers.size === 0 || instance.reconnectTimeout || isTabHidden()) return;
  instance.reconnectDelay = Math.min(instance.reconnectDelay * 1.5, 30000);
  const waitMs = Math.max(1000, Math.floor(Math.random() * instance.reconnectDelay));
  instance.reconnectTimeout = setTimeout(() => {
    instance.reconnectTimeout = null;
    if (instance.subscribers.size > 0 && !isTabHidden()) {
      notifySubscribers(instance, (sub) => sub.onReconnect?.());
      instance.isActive = false;
      startStream(instance);
    }
  }, waitMs);
}

function dispatchStreamEvent(instance: StreamInstance, event: TicketStreamEvent) {
  if (event.type === "TICKET_MESSAGE" && event.message) {
    notifySubscribers(instance, (sub) => sub.onMessage?.(event.message!));
  } else if (event.type === "TICKET_STATUS" && event.status) {
    notifySubscribers(instance, (sub) => {
      sub.onStatus?.(event.status!);
      sub.onUpdate?.({ status: event.status! });
    });
  } else if (event.type === "TICKET_UPDATED") {
    if (event.status) {
      notifySubscribers(instance, (sub) => sub.onStatus?.(event.status!));
    }
    notifySubscribers(instance, (sub) =>
      sub.onUpdate?.({
        status: event.status,
        priority: event.priority,
        assignee: event.assignee,
        tags: event.tags,
        deletedByUser: event.deletedByUser,
        updatedAt: event.updatedAt,
        deleted: event.deleted,
      })
    );
  } else if (event.type === "CONNECTED" && (event.status || event.priority)) {
    notifySubscribers(instance, (sub) => {
      if (event.status) sub.onStatus?.(event.status!);
      sub.onUpdate?.({
        status: event.status,
        priority: event.priority,
      });
    });
  }
}

function startStream(instance: StreamInstance) {
  if (instance.isActive || instance.subscribers.size === 0 || isTabHidden()) return;

  const token = getToken();
  if (!token) return;

  instance.isActive = true;
  instance.abortController = new AbortController();
  const currentController = instance.abortController;

  const run = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/tickets/${encodeURIComponent(instance.ticketId)}/stream`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "text/event-stream",
        },
        signal: currentController.signal,
      });

      if (!response.ok || !response.body) {
        if (response.status === 401 || response.status === 403 || response.status === 404) {
          instance.isActive = false;
          return;
        }
        throw new Error("TICKET_STREAM_CONNECT_FAILED");
      }

      instance.reconnectDelay = 2000;
      const reader = response.body.getReader();
      instance.reader = reader;
      const decoder = new TextDecoder();
      let buffer = "";

      while (instance.isActive && !currentController.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const block of lines) {
          const trimmed = block.trim();
          if (!trimmed || trimmed.startsWith(":")) continue;
          const dataMatch = trimmed.match(/^data:\s*(.+)$/m);
          if (!dataMatch) continue;
          let event: TicketStreamEvent;
          try {
            event = JSON.parse(dataMatch[1]) as TicketStreamEvent;
          } catch (parseErr) {
            console.warn("Failed to parse ticket stream event:", parseErr);
            continue;
          }
          dispatchStreamEvent(instance, event);
        }
      }

      if (instance.reader === reader) instance.reader = null;
      if (instance.abortController === currentController) {
        instance.isActive = false;
        instance.abortController = null;
        if (!isTabHidden() && instance.subscribers.size > 0) {
          scheduleStreamReconnect(instance);
        }
      }
    } catch (err) {
      if (instance.reader) {
        void instance.reader.cancel().catch((cancelErr) => {
          console.warn("Failed to cancel ticket stream reader:", cancelErr);
        });
        instance.reader = null;
      }
      if (!instance.isActive || currentController.signal.aborted || isTabHidden()) return;
      console.warn("Ticket stream disconnected:", err);
      instance.isActive = false;
      instance.abortController = null;
      scheduleStreamReconnect(instance);
    }
  };

  void run();
}

function stopStream(instance: StreamInstance) {
  if (instance.teardownTimeout) {
    clearTimeout(instance.teardownTimeout);
    instance.teardownTimeout = null;
  }
  pauseStream(instance);
  activeStreams.delete(instance.ticketId);
}

function stopAllTicketStreams() {
  Array.from(activeStreams.values()).forEach((instance) => stopStream(instance));
}

export function useTicketStream(
  ticketId: string,
  options: UseTicketStreamOptions
): void {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    if (!ticketId || typeof window === "undefined") return;

    const instance = getOrCreateStream(ticketId);
    if (instance.teardownTimeout) {
      clearTimeout(instance.teardownTimeout);
      instance.teardownTimeout = null;
    }

    const subscriber: UseTicketStreamOptions = {
      onMessage: (msg) => optionsRef.current.onMessage?.(msg),
      onStatus: (st) => optionsRef.current.onStatus?.(st),
      onUpdate: (data) => optionsRef.current.onUpdate?.(data),
      onReconnect: () => optionsRef.current.onReconnect?.(),
    };

    instance.subscribers.add(subscriber);
    if (!instance.isActive) {
      startStream(instance);
    }

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        instance.pausedWhileHidden = true;
        pauseStream(instance);
        return;
      }
      if (!instance.isActive && instance.subscribers.size > 0) {
        if (instance.reconnectTimeout) {
          clearTimeout(instance.reconnectTimeout);
          instance.reconnectTimeout = null;
        }
        const shouldCatchUp = instance.pausedWhileHidden;
        instance.pausedWhileHidden = false;
        instance.reconnectDelay = 2000;
        startStream(instance);
        if (shouldCatchUp) {
          notifySubscribers(instance, (sub) => sub.onReconnect?.());
        }
      }
    };

    const handleLogout = () => stopAllTicketStreams();

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("auth:logout", handleLogout);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("auth:logout", handleLogout);
      instance.subscribers.delete(subscriber);

      if (instance.subscribers.size === 0) {
        instance.teardownTimeout = setTimeout(() => {
          if (instance.subscribers.size === 0) {
            stopStream(instance);
          }
        }, 300);
      }
    };
  }, [ticketId]);
}
