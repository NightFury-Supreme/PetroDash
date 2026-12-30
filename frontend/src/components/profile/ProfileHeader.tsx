import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Check, Coins } from "lucide-react";
import { RankBadge, UserAvatar } from "@/components/ui";

interface ProfileHeaderProps {
  form: {
    profilePicture?: string;
    username: string;
    email?: string;
    role?: string;
    firstName?: string;
    lastName?: string;
    emailVerification?: boolean;
    emailVerified?: boolean;
    coins?: number;
  };
}

export function ProfileHeader({ form }: ProfileHeaderProps) {
  const t = useTranslations("Profile");
  const tCommon = useTranslations("Common");
  const format = useFormatter();

  return (
    <section className="border-b border-foreground/[0.06] pb-5 sm:pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
          <div className="relative shrink-0">
            <UserAvatar
              src={form.profilePicture}
              username={form.firstName || form.username}
              email={form.email}
              size="xl"
              rounded="full"
              className="font-bold text-xl sm:text-2xl text-fg-secondary"
            />
            {form.emailVerification && form.emailVerified && (
              <span className="absolute -bottom-0.5 -end-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-line bg-emerald-500">
                <Check size={11} strokeWidth={3} className="text-white" />
              </span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-semibold text-foreground">
                {`${form.firstName || ''} ${form.lastName || ''}`.trim() || form.username || tCommon('user')}
              </h2>
              <RankBadge rank={form.role || 'user'} />
            </div>
            <p className="truncate text-sm text-fg-dim">
              @{form.username || tCommon('user')}
            </p>
            <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-fg-secondary tabular-nums sm:hidden">
              <Coins size={12} strokeWidth={1.75} className="shrink-0 text-[#FF5722]" />
              <span>{format.number(Number(form.coins || 0))} {t('coins')}</span>
            </div>
          </div>
        </div>
        <div className="hidden sm:flex shrink-0 items-center gap-3">
          <Coins size={16} strokeWidth={1.5} className="shrink-0 text-[#FF5722]" />
          <div>
            <span className="block text-[10px] uppercase tracking-widest text-fg-subtle">{t('balance')}</span>
            <span className="text-sm font-medium text-fg-secondary tabular-nums whitespace-nowrap">
              {format.number(Number(form.coins || 0))} {t('coins')}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
