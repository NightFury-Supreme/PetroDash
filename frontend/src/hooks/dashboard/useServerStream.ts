import { useEffect, useRef } from 'react';
import { createApiUrl } from '@/utils/api/createApiUrl';

export interface ServerStreamEvent {
  type: 'SERVER_CREATED' | 'SERVER_UPDATED' | 'SERVER_DELETED' | 'SERVER_ACTIVE' | string;
  serverId?: string;
  [key: string]: unknown;
}

const subscribers = new Set<(event: ServerStreamEvent) => void>();
let subscriberCount = 0;
let streamAbortController: AbortController | null = null;
let teardownTimeout: ReturnType<typeof setTimeout> | null = null;
let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
let reconnectDelay = 2000;
let isStreamActive = false;
let pausedWhileHidden = false;

function isTabHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

function scheduleReconnect() {
  if (subscriberCount === 0 || reconnectTimeout || isTabHidden()) return;
  reconnectDelay = Math.min(reconnectDelay * 1.5, 30000);
  const waitMs = Math.max(1000, Math.floor(Math.random() * reconnectDelay));
  reconnectTimeout = setTimeout(() => {
    reconnectTimeout = null;
    startSharedStream();
  }, waitMs);
}

function pauseSharedStream() {
  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }
  if (streamAbortController) {
    streamAbortController.abort();
    streamAbortController = null;
  }
  isStreamActive = false;
}

function startSharedStream() {
  if (isStreamActive || subscriberCount === 0 || isTabHidden()) return;

  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  if (!token) return;

  isStreamActive = true;
  streamAbortController = new AbortController();
  const currentAbortController = streamAbortController;

  const runStream = async () => {
    let stabilityTimer: ReturnType<typeof setTimeout> | null = null;
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    try {
      const response = await fetch(createApiUrl('/api/servers/stream').toString(), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
        },
        signal: currentAbortController.signal,
      });

      if (response.status === 401 || response.status === 403) {
        stopSharedStream();
        return;
      }

      if (!response.ok || !response.body) {
        throw new Error('STREAM_CONNECT_FAILED');
      }

      stabilityTimer = setTimeout(() => {
        reconnectDelay = 2000;
      }, 30000);

      reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (streamAbortController === currentAbortController) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() || '';

        for (const block of blocks) {
          const dataLine = block.split('\n').find((l) => l.startsWith('data:'));
          if (dataLine) {
            const rawData = dataLine.slice(5).trim();
            try {
              const payload = JSON.parse(rawData);
              if (payload?.type && payload.type !== 'CONNECTED') {
                subscribers.forEach((cb) => {
                  try {
                    cb(payload);
                  } catch (cbErr) {
                    console.error('Server stream subscriber error:', cbErr);
                  }
                });
              }
            } catch (parseErr) {
              console.warn('Failed to parse server stream payload:', parseErr);
            }
          }
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      console.warn('Server stream disconnected:', err);
    } finally {
      if (stabilityTimer) {
        clearTimeout(stabilityTimer);
        stabilityTimer = null;
      }
      if (reader) {
        void reader.cancel().catch((cancelErr) => {
          console.warn('Failed to cancel server stream reader:', cancelErr);
        });
      }
      if (streamAbortController === currentAbortController) {
        isStreamActive = false;
        streamAbortController = null;
      }
    }

    if (subscriberCount > 0 && !isStreamActive && !isTabHidden()) {
      scheduleReconnect();
    }
  };

  void runStream();
}

function stopSharedStream() {
  if (teardownTimeout) {
    clearTimeout(teardownTimeout);
    teardownTimeout = null;
  }
  pauseSharedStream();
  pausedWhileHidden = false;
  reconnectDelay = 2000;
}

export function useServerStream(onEvent: (event: ServerStreamEvent) => void) {
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let isMounted = true;
    subscriberCount++;

    if (teardownTimeout) {
      clearTimeout(teardownTimeout);
      teardownTimeout = null;
    }

    const listener = (event: ServerStreamEvent) => {
      if (isMounted) {
        onEventRef.current(event);
      }
    };

    subscribers.add(listener);

    if (!isStreamActive) {
      startSharedStream();
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        pausedWhileHidden = true;
        pauseSharedStream();
        return;
      }
      if (!isStreamActive && subscriberCount > 0) {
        if (reconnectTimeout) {
          clearTimeout(reconnectTimeout);
          reconnectTimeout = null;
        }
        const shouldNotifyCatchup = pausedWhileHidden;
        pausedWhileHidden = false;
        reconnectDelay = 2000;
        startSharedStream();
        if (shouldNotifyCatchup) {
          subscribers.forEach((cb) => {
            try {
              cb({ type: 'STREAM_RECONNECTED' });
            } catch (cbErr) {
              console.error('Server stream reconnect subscriber error:', cbErr);
            }
          });
        }
      }
    };

    const handleLogout = () => {
      stopSharedStream();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('auth:logout', handleLogout);

    return () => {
      isMounted = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('auth:logout', handleLogout);
      subscribers.delete(listener);
      subscriberCount--;

      if (subscriberCount === 0) {
        teardownTimeout = setTimeout(() => {
          if (subscriberCount === 0) {
            stopSharedStream();
          }
        }, 200);
      }
    };
  }, []);
}
