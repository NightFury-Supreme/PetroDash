import React from "react";
import { useTranslations } from "next-intl";
import { Check, Coins } from "lucide-react";
import { UserAvatar } from "@/components/ui";

interface ProfileHeaderProps {
  form: {
    profilePicture?: string;
    username: string;
    email?: string;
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

  return (
    <section className="border-b border-foreground/[0.06] pb-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="relative">
            <UserAvatar
              src={form.profilePicture}
              username={form.firstName || form.username}
              email={form.email}
              size="xl"
              rounded="full"
              className="font-bold text-2xl text-fg-secondary"
            />
            {form.emailVerification && form.emailVerified && (
              <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-line bg-emerald-500">
                <Check size={11} strokeWidth={3} className="text-white" />
              </span>
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-fg-secondary">
                {`${form.firstName || ''} ${form.lastName || ''}`.trim() || form.username || tCommon('user')}
              </h2>
            </div>
            <p className="mt-1 text-sm text-fg-dim">
              @{form.username || tCommon('user')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-3">
            <Coins size={16} className="text-[#FF5722]" />
            <div>
              <span className="block text-[10px] uppercase tracking-widest text-fg-subtle">{t('balance')}</span>
              <span className="text-sm font-medium text-fg-secondary">{form.coins || 0} {t('coins')}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
