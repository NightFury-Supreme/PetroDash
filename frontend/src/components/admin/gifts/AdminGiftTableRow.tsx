import React from "react";
import { Settings, Trash, Users, Coins, Cpu, MemoryStick, HardDrive, Server } from "lucide-react";
import { Link } from "@/i18n/routing";
import { RowActionButton, StatusIndicator, UserAvatar } from "@/components/ui";
import { useFormatter, useTranslations } from "next-intl";
import type { AdminGiftItem } from "./types";

interface AdminGiftTableRowProps {
  gift: AdminGiftItem;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onRedemptions: (id: string) => void;
  cols: string;
}

interface GiftRowActionsProps {
  giftId: string;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onRedemptions: (id: string) => void;
  redemptionsTitle: string;
  editTitle: string;
  deleteTitle: string;
  className?: string;
}

function GiftRowActions({
  giftId,
  onEdit,
  onDelete,
  onRedemptions,
  redemptionsTitle,
  editTitle,
  deleteTitle,
  className = "",
}: GiftRowActionsProps) {
  return (
    <div className={`min-w-0 shrink-0 lg:text-end ${className}`}>
      <div className="flex justify-end gap-1.5 sm:gap-2">
        <RowActionButton
          variant="default"
          onClick={() => onRedemptions(giftId)}
          title={redemptionsTitle}
        >
          <Users size={15} />
        </RowActionButton>
        <RowActionButton
          variant="default"
          onClick={() => onEdit(giftId)}
          title={editTitle}
        >
          <Settings size={15} />
        </RowActionButton>
        <RowActionButton
          variant="danger"
          onClick={() => onDelete(giftId)}
          title={deleteTitle}
        >
          <Trash size={15} />
        </RowActionButton>
      </div>
    </div>
  );
}

export function AdminGiftTableRow({
  gift,
  onEdit,
  onDelete,
  onRedemptions,
  cols,
}: AdminGiftTableRowProps) {
  const t = useTranslations('Admin.gifts');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  const renderRewards = () => {
    const badges = [];
    if (gift.rewards?.coins) badges.push({ text: `${format.number(gift.rewards.coins)} ${gift.rewards.coins === 1 ? t('coin') : t('coins')}`, icon: Coins });
    if (gift.rewards?.resources?.cpuPercent) badges.push({ text: `${format.number(gift.rewards.resources.cpuPercent)}% ${t('cpu')}`, icon: Cpu });
    if (gift.rewards?.resources?.memoryMb) badges.push({ text: `${format.number(gift.rewards.resources.memoryMb)}MB ${t('ram')}`, icon: MemoryStick });
    if (gift.rewards?.resources?.diskMb) badges.push({ text: `${format.number(gift.rewards.resources.diskMb)}MB ${t('disk')}`, icon: HardDrive });
    if (gift.rewards?.resources?.serverSlots) badges.push({ text: `${format.number(gift.rewards.resources.serverSlots)} ${gift.rewards.resources.serverSlots === 1 ? t('slot') : t('slots')}`, icon: Server });

    if (badges.length === 0) return <span className="text-[11px] sm:text-[10px] text-fg-faint">{t('noRewards')}</span>;

    return (
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {badges.map((b, i) => {
          const Icon = b.icon;
          return (
            <React.Fragment key={i}>
              {i > 0 && <span className="text-fg-ghost select-none text-[9px]">·</span>}
              <div className="flex items-center gap-1 font-normal text-fg-muted text-[11px] sm:text-[10px] leading-tight">
                <Icon size={10} strokeWidth={1.5} className="text-foreground shrink-0" />
                <span className="truncate tabular-nums">{b.text}</span>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  const isExpired = gift.validUntil && new Date(gift.validUntil) < new Date();
  const redemptionsTitle = t('viewRedemptions');
  const editTitle = t('editGift');
  const deleteTitle = t('deleteGift');

  return (
    <div className={`group flex flex-col gap-3 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] lg:grid ${cols} lg:gap-4 lg:py-5 lg:items-center`}>
      <div className="flex items-start justify-between gap-3 lg:block lg:min-w-0">
        <div className="min-w-0 flex-1">
          <span className="block truncate font-mono text-sm text-fg-body">{gift.code}</span>
          {gift.description ? (
            <span className="block truncate font-mono text-[10px] text-fg-subtle mt-0.5" title={gift.description}>
              {gift.description}
            </span>
          ) : (
            <span className="block truncate font-mono text-[10px] text-fg-subtle mt-0.5" title={gift.id}>
              {gift.id}
            </span>
          )}
        </div>

        <GiftRowActions
          giftId={gift.id}
          onEdit={onEdit}
          onDelete={onDelete}
          onRedemptions={onRedemptions}
          redemptionsTitle={redemptionsTitle}
          editTitle={editTitle}
          deleteTitle={deleteTitle}
          className="lg:hidden"
        />
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:contents">
        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t('creator')}</p>
          {gift.createdBy?.id ? (
            <Link
              href={`/admin/users/${gift.createdBy.id}`}
              className="flex items-center gap-2 group/link w-fit max-w-full"
            >
              <UserAvatar
                src={gift.createdBy.profilePicture}
                username={gift.createdBy.username}
                email={gift.createdBy.email}
                size="sm"
                rounded="full"
                alt={tCommon('avatar')}
              />
              <div className="min-w-0">
                <p className="text-xs text-fg-secondary group-hover/link:text-[#FF5722] transition-colors truncate">
                  {gift.createdBy.username}
                </p>
                <p className="text-[10px] text-fg-faint truncate">
                  {gift.createdBy.email || gift.createdBy.id}
                </p>
              </div>
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <UserAvatar
                username={tCommon('system')}
                size="sm"
                rounded="full"
                alt={tCommon('avatar')}
              />
              <div className="min-w-0">
                <p className="text-xs text-fg-secondary truncate">
                  {tCommon('system')}
                </p>
                <p className="text-[10px] text-fg-faint truncate">
                  {tCommon('system')}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t('rewards')}</p>
          {renderRewards()}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-x-3 gap-y-2 lg:contents">
        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t('uses')}</p>
          <span className="text-xs sm:text-sm text-fg-muted tabular-nums truncate block">
            {format.number(gift.redeemedCount || 0)} / {gift.maxRedemptions ? format.number(gift.maxRedemptions) : "∞"}
          </span>
        </div>

        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t('expires')}</p>
          <span className="text-xs sm:text-sm text-fg-muted tabular-nums truncate block">
            {gift.validUntil ? format.dateTime(new Date(gift.validUntil), { year: 'numeric', month: 'short', day: 'numeric' }) : tCommon('never')}
          </span>
        </div>

        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">{tCommon('status')}</p>
          <StatusIndicator
            status={isExpired ? 'expired' : gift.enabled ? 'enabled' : 'disabled'}
            label={isExpired ? t('statusExpired') : gift.enabled ? t('statusEnabled') : t('statusDisabled')}
            size="sm"
          />
        </div>
      </div>

      <GiftRowActions
        giftId={gift.id}
        onEdit={onEdit}
        onDelete={onDelete}
        onRedemptions={onRedemptions}
        redemptionsTitle={redemptionsTitle}
        editTitle={editTitle}
        deleteTitle={deleteTitle}
        className="hidden lg:block"
      />
    </div>
  );
}
