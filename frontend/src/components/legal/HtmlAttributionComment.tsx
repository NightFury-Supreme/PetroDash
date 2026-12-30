'use client';

import { useEffect } from 'react';
import packageInfo from '../../../package.json';

const BANNER_MARKER = 'Powered by PteroDash';

const ATTRIBUTION_COMMENT = [
  '',
  '  ____  _                 ____            _',
  ' |  _ \\| |_ ___ _ __ ___ |  _ \\  __ _ ___| |__',
  " | |_) | __/ _ \\ '__/ _ \\| | | |/ _` / __| '_ \\",
  ' |  __/| ||  __/ | | (_) | |_| | (_| \\__ \\ | | |',
  ' |_|    \\__\\___|_|  \\___/|____/ \\__,_|___/_| |_|',
  '',
  `  ${BANNER_MARKER} v${packageInfo.version} (open-source software by NightFury-Supreme)`,
  '  Source: https://github.com/NightFury-Supreme/PetroDash',
  '',
  '  This website is independently owned and operated by its own administrator.',
  '  It is NOT operated, controlled, endorsed, or monitored by PteroDash or',
  '  NightFury-Supreme. PteroDash and its creator are not responsible for this',
  "  site's services, payments, refunds, ads, rewards, user data, content,",
  '  policies, abuse reports, or any legal claims arising from its use.',
  '',
].join('\n');

export function HtmlAttributionComment() {
  useEffect(() => {
    const root = document.documentElement;
    for (let i = root.childNodes.length - 1; i >= 0; i -= 1) {
      const node = root.childNodes[i];
      if (node.nodeType === Node.COMMENT_NODE && node.nodeValue?.includes(BANNER_MARKER)) {
        return;
      }
    }
    const comment = document.createComment(ATTRIBUTION_COMMENT);
    root.appendChild(comment);
    return () => {
      if (comment.parentNode === root) {
        root.removeChild(comment);
      }
    };
  }, []);

  return null;
}
