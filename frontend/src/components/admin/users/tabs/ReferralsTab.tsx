import React, { useState } from "react";
import { InfoRow } from "@/components/admin/users/AdminInfoRow";
import { Key, User } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/Pagination";
import { Link } from "@/i18n/routing";
import { useTranslations, useFormatter } from "next-intl";
import type { UserReferralData } from "@/hooks/admin/users/types";

interface ReferralsTabProps {
  referral: UserReferralData | null;
  onSaveCode: (code: string) => Promise<unknown>;
  referralPage: number;
  setReferralPage: (page: number) => void;
  REFERRAL_PAGE_SIZE: number;
  readOnly?: boolean;
}

export function ReferralsTab({
  referral,
  onSaveCode,
  referralPage,
  setReferralPage,
  REFERRAL_PAGE_SIZE,
  readOnly = false,
}: ReferralsTabProps) {
  const referralCode = referral?.code || '';
  const [codeDraft, setCodeDraft] = useState(referralCode);
  const [prevReferralCode, setPrevReferralCode] = useState(referralCode);
  const [editingCode, setEditingCode] = useState(false);
  const referredUsers = referral?.referredUsers || [];
  const totalUsers = referral?.meta?.total || 0;
  const totalPages = Math.ceil(totalUsers / REFERRAL_PAGE_SIZE) || 1;
  const t = useTranslations('admin.users');
  const format = useFormatter();

  if (prevReferralCode !== referralCode) {
    setPrevReferralCode(referralCode);
    setCodeDraft(referralCode);
  }

  const handleSave = async () => {
    const normalized = codeDraft.trim().toUpperCase().replace(/[^A-Z0-9-_]/g, '');
    if (!normalized) return false;
    const success = await onSaveCode(normalized); if (success === false) return false;
    
    setCodeDraft(normalized);
    setEditingCode(false);
    return true;
  };

  return (
    <div className="space-y-8">
      <section className="grid grid-cols-1 divide-y divide-foreground/[0.06] sm:grid-cols-3 sm:divide-y-0 border-y border-foreground/[0.06]">
        {[
          { label: t('usersReferred'), value: totalUsers, suffix: t('usersSuffix') },
          { label: t('coinsEarned'), value: referral?.coinsEarned ?? 0, suffix: t('coinsSuffix') },
          { label: t('successful'), value: referral?.referredCount ?? 0, suffix: t('rewardsSuffix') },
        ].map((item, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-3 px-4 py-3.5 sm:block sm:px-5 sm:py-5 sm:border-e sm:border-foreground/[0.06] sm:last:border-e-0"
          >
            <p className="text-[10px] font-medium uppercase tracking-[0.13em] text-fg-faint">{item.label}</p>
            <p className="shrink-0 sm:mt-1.5 text-lg sm:text-xl font-semibold tabular-nums text-foreground">
              {format.number(item.value)} <span className="text-xs sm:text-sm font-normal text-fg-subtle">{item.suffix}</span>
            </p>
          </div>
        ))}
      </section>
      <section>
        <div className="divide-y divide-foreground/[0.06]">
          <InfoRow
            icon={<Key size={14} />}
            label={t('referralCode')}
            description={t('referralCodeDesc')}
            value={referral?.code || t('notSet')}
            editing={editingCode}
            draft={codeDraft}
            field="code"
            hideEditButton={readOnly}
            onEdit={() => setEditingCode(true)}
            onCancel={() => {
              setEditingCode(false);
              setCodeDraft(referral?.code || '');
            }}
            onSave={handleSave}
            customEdit={
              <input
                value={codeDraft}
                onChange={(e) => setCodeDraft(e.target.value.toUpperCase().replace(/[^A-Z0-9-_]/g, ''))}
                
                maxLength={20}
                minLength={3}
                autoFocus
                placeholder={t('referralCodePlaceholder')}
                className="h-9 w-full rounded-lg border bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:ring-1 transition-all border-[#FF5722]/50 focus:ring-[#FF5722]/50"
              />
            }
          />
        </div>
      </section>
      <section>
        <div className="mb-4 sm:mb-5 flex items-end justify-between border-t border-foreground/[0.06] pt-6 sm:pt-7">
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('referredUsers')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('referredUsersDesc')}</p>
          </div>
        </div>
        <div className="hidden gap-4 grid-cols-[minmax(200px,1fr)_180px_120px] border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/25 md:grid">
          <span>{t('userCol')}</span>
          <span>{t('joinedCol')}</span>
          <span className="text-end">{t('actionCol')}</span>
        </div>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
          {referredUsers.length === 0 ? (
            <EmptyState icon={User} title={t('noReferralsYet')} />
          ) : (
            referredUsers.map((u) => {
              const joined = u.createdAt
                ? format.dateTime(new Date(u.createdAt), { year: 'numeric', month: 'short', day: 'numeric' })
                : '—';
              return (
                <div
                  key={u.id}
                  className="flex flex-col gap-2 px-4 py-4 sm:px-5 md:grid md:gap-4 md:grid-cols-[minmax(200px,1fr)_180px_120px] md:items-center hover:bg-foreground/[0.02] transition"
                >
                  <div className="flex items-center justify-between gap-3 md:contents">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center text-fg-dim">
                        <User size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{u.username}</p>
                        <p className="truncate text-xs text-fg-dim">{u.email}</p>
                      </div>
                    </div>
                    <div className="shrink-0 md:hidden">
                      <Link
                        href={`/admin/users/${u.id}`}
                        className="inline-flex h-8 items-center justify-center rounded border border-foreground/[0.07] bg-foreground/[0.035] px-3 text-xs font-medium text-fg-secondary transition hover:bg-foreground/[0.07]"
                      >
                        {t('manage')}
                      </Link>
                    </div>
                  </div>
                  <div className="ps-11 md:ps-0">
                    <p className="text-xs text-fg-dim tabular-nums">{joined}</p>
                  </div>
                  <div className="hidden md:flex justify-end">
                    <Link
                      href={`/admin/users/${u.id}`}
                      className="inline-flex h-8 items-center justify-center rounded border border-foreground/[0.07] bg-foreground/[0.035] px-3 text-xs font-medium text-fg-secondary transition hover:bg-foreground/[0.07]"
                    >
                      {t('manage')}
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>
        <Pagination
          currentPage={referralPage}
          totalPages={totalPages}
          totalItems={totalUsers}
          pageSize={REFERRAL_PAGE_SIZE}
          onPageChange={setReferralPage}
          itemName={t('usersItemName')}
        />
      </section>
    </div>
  );
}
