"use client";

import React from "react";
import { Coins, Gavel, Check } from "lucide-react";
import { RankBadge, UserAvatar } from "@/components/ui";
import { useFormatter, useTranslations } from "next-intl";

export interface UserDetailProfileBannerProps {
  user: {
    username?: string;
    email?: string;
    role?: string;
    profilePicture?: string;
    coins?: number;
    emailVerified?: boolean;
  };
  isBanned?: boolean;
}

export function UserDetailProfileBanner({ user, isBanned }: UserDetailProfileBannerProps) {
  const t = useTranslations('admin.users');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  return (
    <section className="border-b border-foreground/[0.06] pb-5 sm:pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
          <div className="relative shrink-0">
            <UserAvatar
              src={user.profilePicture}
              username={user.username}
              email={user.email}
              size="xl"
              rounded="full"
              alt={tCommon('avatar')}
            />
            {isBanned && (
              <span
                title={t('banned')}
                className="absolute -bottom-0.5 -end-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-line bg-red-500 shadow-md"
              >
                <Gavel size={11} strokeWidth={2.5} className="text-white" />
              </span>
            )}
            {!isBanned && user.emailVerified && (
              <span
                title={tCommon('verified')}
                className="absolute -bottom-0.5 -end-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-line bg-emerald-500 shadow-md"
              >
                <Check size={11} strokeWidth={3} className="text-white" />
              </span>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-semibold text-foreground">
                {user.username || tCommon('username')}
              </h2>
              <RankBadge rank={user.role || 'user'} />
            </div>
            <p className="truncate text-sm text-fg-dim">{user.email}</p>
            <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-fg-secondary tabular-nums sm:hidden">
              <Coins size={12} strokeWidth={1.75} className="shrink-0 text-[#FF5722]" />
              <span>{format.number(user.coins || 0)} {tCommon('coins')}</span>
            </div>
          </div>
        </div>

        <div className="hidden sm:flex shrink-0 items-center gap-3">
          <Coins size={16} strokeWidth={1.5} className="shrink-0 text-foreground" />
          <div>
            <span className="block text-[10px] uppercase tracking-widest text-fg-subtle">
              {tCommon('balance')}
            </span>
            <span className="text-sm font-normal tabular-nums text-fg-secondary">
              {format.number(user.coins || 0)} {tCommon('coins')}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default UserDetailProfileBanner;
