'use client';

import React from 'react';

export interface AnsiSegment {
  text: string;
  style?: React.CSSProperties;
}

const ANSI_16 = [
  '#4B5563', '#EF4444', '#22C55E', '#EAB308', '#3B82F6', '#A855F7', '#06B6D4', '#E5E7EB',
  '#6B7280', '#F87171', '#4ADE80', '#FACC15', '#60A5FA', '#C084FC', '#22D3EE', '#FFFFFF',
];

const NON_SGR_ESCAPE = /\u001B\][^\u0007\u001B]*(?:\u0007|\u001B\\)|\u001B\[[0-9;?]*[\x20-\x2F]*[A-Z@\[\\\]^_`a-ln-z{|}~]|\u001B[@A-Z\\\]^_-]/g;
const SGR_TOKEN = /\u001B\[([0-9;]*)m/g;
const LOG_PATTERN = /^(\s*>?\.*\s*)(\[\d{2}:\d{2}:\d{2}(?:\s+([A-Z]+))?\]\s*:?)(.*)$/;

export function sanitizeConsoleLine(raw: string): string {
  const withoutControls = String(raw ?? '').replace(NON_SGR_ESCAPE, '');
  const parts = withoutControls.split('\r');
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (parts[i].length > 0) return parts[i];
  }
  return '';
}

function ansi256ToHex(index: number): string {
  const n = Math.max(0, Math.min(255, index));
  if (n < 16) return ANSI_16[n];
  if (n >= 232) {
    const shade = 8 + (n - 232) * 10;
    const hex = shade.toString(16).padStart(2, '0');
    return `#${hex}${hex}${hex}`;
  }
  const c = n - 16;
  const levels = [0, 95, 135, 175, 215, 255];
  const r = levels[Math.floor(c / 36)];
  const g = levels[Math.floor((c % 36) / 6)];
  const b = levels[c % 6];
  return `rgb(${r}, ${g}, ${b})`;
}

interface SgrState {
  color?: string;
  backgroundColor?: string;
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
}

function stateToStyle(state: SgrState): React.CSSProperties | undefined {
  const style: React.CSSProperties = {};
  if (state.color) style.color = state.color;
  if (state.backgroundColor) style.backgroundColor = state.backgroundColor;
  if (state.bold) style.fontWeight = 600;
  if (state.dim) style.opacity = 0.65;
  if (state.italic) style.fontStyle = 'italic';
  if (state.underline) style.textDecoration = 'underline';
  return Object.keys(style).length > 0 ? style : undefined;
}

function applySgrCodes(state: SgrState, rawCodes: string) {
  const codes = rawCodes ? rawCodes.split(';').map((v) => Number(v || 0)) : [0];
  for (let i = 0; i < codes.length; i += 1) {
    const code = codes[i];
    if (code === 0) {
      state.color = undefined;
      state.backgroundColor = undefined;
      state.bold = false;
      state.dim = false;
      state.italic = false;
      state.underline = false;
    } else if (code === 1) state.bold = true;
    else if (code === 2) state.dim = true;
    else if (code === 3) state.italic = true;
    else if (code === 4) state.underline = true;
    else if (code === 22) { state.bold = false; state.dim = false; }
    else if (code === 23) state.italic = false;
    else if (code === 24) state.underline = false;
    else if (code === 39) state.color = undefined;
    else if (code === 49) state.backgroundColor = undefined;
    else if (code >= 30 && code <= 37) state.color = ANSI_16[code - 30];
    else if (code >= 90 && code <= 97) state.color = ANSI_16[code - 90 + 8];
    else if (code >= 40 && code <= 47) state.backgroundColor = ANSI_16[code - 40];
    else if (code >= 100 && code <= 107) state.backgroundColor = ANSI_16[code - 100 + 8];
    else if ((code === 38 || code === 48) && codes[i + 1] === 5 && codes[i + 2] !== undefined) {
      const target = ansi256ToHex(codes[i + 2]);
      if (code === 38) state.color = target;
      else state.backgroundColor = target;
      i += 2;
    } else if ((code === 38 || code === 48) && codes[i + 1] === 2 && codes[i + 4] !== undefined) {
      const rgb = `rgb(${codes[i + 2]}, ${codes[i + 3]}, ${codes[i + 4]})`;
      if (code === 38) state.color = rgb;
      else state.backgroundColor = rgb;
      i += 4;
    }
  }
}

function renderPlainLogLine(line: string): React.ReactNode {
  if (line.startsWith('> ')) {
    return <span style={{ color: '#FF7A4D' }}>{line}</span>;
  }
  const match = LOG_PATTERN.exec(line);
  if (match) {
    const [, prefix, bracket, level, rest] = match;
    const upper = (level || '').toUpperCase();
    const isErr = upper === 'ERROR' || upper === 'FATAL' || upper === 'SEVERE';
    const isWarn = upper === 'WARN' || upper === 'WARNING';
    const badgeColor = isErr ? '#F87171' : isWarn ? '#FACC15' : '#60A5FA';
    const bodyColor = isErr ? '#FCA5A5' : isWarn ? '#FDE68A' : '#E5E7EB';
    return (
      <>
        {prefix && <span style={{ color: '#6B7280' }}>{prefix}</span>}
        <span style={{ color: badgeColor, fontWeight: isErr || isWarn ? 600 : 400 }}>{bracket}</span>
        <span style={{ color: bodyColor }}>{rest}</span>
      </>
    );
  }
  if (/error|exception|fatal|severe|caused by:/i.test(line)) {
    return <span style={{ color: '#F87171' }}>{line}</span>;
  }
  if (/\bwarn(?:ing)?\b/i.test(line)) {
    return <span style={{ color: '#FACC15' }}>{line}</span>;
  }
  return line;
}

export function renderAnsiLine(line: string): React.ReactNode {
  SGR_TOKEN.lastIndex = 0;
  if (!SGR_TOKEN.test(line)) {
    return renderPlainLogLine(line);
  }
  SGR_TOKEN.lastIndex = 0;
  const state: SgrState = { bold: false, dim: false, italic: false, underline: false };
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = SGR_TOKEN.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(<span key={key++} style={stateToStyle(state)}>{line.slice(lastIndex, match.index)}</span>);
    }
    applySgrCodes(state, match[1]);
    lastIndex = SGR_TOKEN.lastIndex;
  }

  if (lastIndex < line.length) {
    nodes.push(<span key={key++} style={stateToStyle(state)}>{line.slice(lastIndex)}</span>);
  }
  return nodes;
}
