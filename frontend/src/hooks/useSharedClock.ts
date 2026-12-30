'use client';

import { useCallback, useSyncExternalStore } from 'react';

interface ClockChannel {
  intervalMs: number;
  now: number;
  subscribers: Set<() => void>;
  timer: ReturnType<typeof setInterval> | null;
  visibilityHandler: (() => void) | null;
}

const channels = new Map<number, ClockChannel>();

function notify(channel: ClockChannel): void {
  channel.now = Date.now();
  channel.subscribers.forEach((cb) => cb());
}

function startTimer(channel: ClockChannel): void {
  if (channel.timer !== null) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  channel.timer = setInterval(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    notify(channel);
  }, channel.intervalMs);
}

function stopTimer(channel: ClockChannel): void {
  if (channel.timer !== null) {
    clearInterval(channel.timer);
    channel.timer = null;
  }
}

function getChannel(intervalMs: number): ClockChannel {
  let channel = channels.get(intervalMs);
  if (!channel) {
    channel = {
      intervalMs,
      now: Date.now(),
      subscribers: new Set(),
      timer: null,
      visibilityHandler: null,
    };
    channels.set(intervalMs, channel);
  }
  return channel;
}

function noopSubscribe(): () => void {
  return () => {};
}

function getServerSnapshot(): number {
  return 0;
}

export function useSharedClock(intervalMs = 30000, active = true): number {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!active) return noopSubscribe();
      const channel = getChannel(intervalMs);
      channel.subscribers.add(listener);
      if (channel.subscribers.size === 1) {
        channel.now = Date.now();
        startTimer(channel);
        if (typeof document !== 'undefined') {
          const onVisibility = () => {
            if (document.visibilityState === 'visible') {
              notify(channel);
              startTimer(channel);
            } else {
              stopTimer(channel);
            }
          };
          channel.visibilityHandler = onVisibility;
          document.addEventListener('visibilitychange', onVisibility);
        }
      }
      return () => {
        channel.subscribers.delete(listener);
        if (channel.subscribers.size === 0) {
          stopTimer(channel);
          if (typeof document !== 'undefined' && channel.visibilityHandler) {
            document.removeEventListener('visibilitychange', channel.visibilityHandler);
            channel.visibilityHandler = null;
          }
          channels.delete(intervalMs);
        }
      };
    },
    [intervalMs, active]
  );

  const getSnapshot = useCallback(() => {
    if (!active) return 0;
    return channels.get(intervalMs)?.now ?? 0;
  }, [intervalMs, active]);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
