"use client";

import React from 'react';
import ReactMarkdown from 'react-markdown';

export function UpdateReleaseNotes({ notes }: { notes: string }) {
  return (
    <div className="prose dark:prose-invert prose-sm max-w-none min-w-0 overflow-hidden break-words text-fg-dim
      [&_h1]:text-fg-secondary [&_h1]:text-base [&_h1]:font-semibold [&_h1]:mb-2 [&_h1]:mt-4
      [&_h2]:text-fg-secondary [&_h2]:text-sm [&_h2]:font-semibold [&_h2]:mb-2 [&_h2]:mt-4
      [&_h3]:text-fg-muted [&_h3]:text-xs [&_h3]:font-semibold [&_h3]:mb-1.5 [&_h3]:mt-3
      [&_p]:text-fg-dim [&_p]:text-xs [&_p]:leading-relaxed [&_p]:mb-2
      [&_ul]:text-fg-dim [&_ul]:text-xs [&_ul]:list-disc [&_ul]:ps-4 [&_ul]:space-y-1 [&_ul]:mb-2
      [&_ol]:text-fg-dim [&_ol]:text-xs [&_ol]:list-decimal [&_ol]:ps-4 [&_ol]:space-y-1 [&_ol]:mb-2
      [&_li]:text-fg-dim [&_li]:text-xs
      [&_strong]:text-fg-muted [&_strong]:font-semibold
      [&_a]:text-[#FF5722] [&_a]:hover:underline [&_a]:break-all
      [&_code]:text-fg-secondary [&_code]:bg-foreground/[0.05] [&_code]:px-1 [&_code]:rounded [&_code]:text-[11px] [&_code]:break-words
      [&_pre]:bg-surface-2 [&_pre]:rounded-md [&_pre]:p-3 [&_pre]:border [&_pre]:border-foreground/[0.06] [&_pre]:overflow-x-auto [&_pre]:max-w-full
      [&_hr]:border-foreground/[0.06]">
      <ReactMarkdown>{notes}</ReactMarkdown>
    </div>
  );
}
