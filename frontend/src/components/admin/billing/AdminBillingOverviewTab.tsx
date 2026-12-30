'use client';

import { useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { Layers, Clock, Check, AlertTriangle, Loader2, Coins, Server, ShieldAlert, ArrowLeftRight, RefreshCw, Crown, ArrowRight } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { formatCoins, type AdminBillingOverview, type BillingConfig, type BillingMode } from '@/utils/billing';

interface AdminBillingOverviewTabProps {
  overview: AdminBillingOverview | null;
  billing: BillingConfig;
  currency: string;
  saving: boolean;
  onSwitchMode: (mode: BillingMode, convertExisting: boolean) => Promise<boolean>;
}

export function AdminBillingOverviewTab({
  overview,
  billing,
  currency,
  saving,
  onSwitchMode,
}: AdminBillingOverviewTabProps) {
  const t = useTranslations('AdminBilling');
  const tCommon = useTranslations('Common');
  const tDashboard = useTranslations('Dashboard');
  const format = useFormatter();
  const locale = useLocale();
  const [confirmMode, setConfirmMode] = useState<BillingMode | null>(null);
  const [convertExisting, setConvertExisting] = useState(false);

  const handleConfirm = async () => {
    if (!confirmMode) return;
    const ok = await onSwitchMode(confirmMode, convertExisting);
    if (ok) {
      setConfirmMode(null);
      setConvertExisting(false);
    }
  };

  const models: Array<{
    mode: BillingMode;
    icon: typeof Layers;
    title: string;
    desc: string;
    features: string[];
  }> = [
    {
      mode: 'classic',
      icon: Layers,
      title: t('models.classicTitle'),
      desc: t('models.classicDesc'),
      features: [t('models.classicF1'), t('models.classicF2'), t('models.classicF3')],
    },
    {
      mode: 'hourly',
      icon: Clock,
      title: t('models.hourlyTitle'),
      desc: t('models.hourlyDesc'),
      features: [t('models.hourlyF1'), t('models.hourlyF2'), t('models.hourlyF3')],
    },
  ];

  const currentModel = models.find((m) => m.mode === billing.mode) || models[0];
  const targetModel = confirmMode ? models.find((m) => m.mode === confirmMode) || null : null;
  const affectedServers = confirmMode === 'hourly' ? (overview?.classicServers ?? 0) : (overview?.hourlyServers ?? 0);
  const TargetIcon = targetModel?.icon || ArrowLeftRight;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t('models.heading')}</h2>
        <p className="mt-1 text-sm text-fg-dim">{t('models.subheading')}</p>
      </div>

      <section className="grid grid-cols-2 border-y border-foreground/[0.06] lg:grid-cols-4">
        <KpiCell icon={ArrowLeftRight} label={t('kpi.activeModel')} value={currentModel.mode === 'hourly' ? t('models.hourlyShort') : t('models.classicShort')} />
        {billing.mode === 'hourly' ? (
          <>
            <KpiCell icon={Server} label={t('kpi.hourlyServers')} value={format.number(overview?.hourlyServers ?? 0)} />
            <KpiCell icon={Coins} label={t('kpi.creditsCirculating')} value={formatCoins(overview?.totalCreditsCirculating ?? 0, locale)} />
            <KpiCell icon={ShieldAlert} label={t('kpi.exchangeRate')} value={`${formatCoins(billing.topUp.creditsPerCurrencyUnit, locale)} / ${currency}`} />
          </>
        ) : (
          <>
            <KpiCell icon={Server} label={t('kpi.planServers')} value={format.number(overview?.classicServers ?? 0)} />
            <KpiCell icon={Crown} label={t('kpi.activePlans')} value={format.number(overview?.activeSubscriptions ?? 0)} />
            <KpiCell
              icon={RefreshCw}
              label={t('kpi.serverRenewal')}
              value={
                billing.renewal.enabled
                  ? `${billing.renewal.costCoins > 0 ? `${formatCoins(billing.renewal.costCoins, locale)} ${tDashboard('billing.coins')}` : t('renewal.free')} / ${billing.renewal.intervalHours}h`
                  : t('kpi.disabled')
              }
            />
          </>
        )}
      </section>

      <section className="grid grid-cols-1 divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:grid-cols-2 md:divide-y-0 md:[&>*:not(:first-child)]:border-s md:[&>*:not(:first-child)]:border-foreground/[0.06]">
        {models.map(({ mode, icon: Icon, title, desc, features }) => {
          const active = billing.mode === mode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              disabled={active || saving}
              onClick={() => setConfirmMode(mode)}
              className={`flex flex-col justify-between px-4 py-4 sm:px-6 sm:py-5 text-start transition-colors ${
                active
                  ? 'cursor-default bg-foreground/[0.025]'
                  : 'cursor-pointer bg-transparent hover:bg-foreground/[0.025] disabled:cursor-not-allowed disabled:opacity-50'
              }`}
            >
              <div className="w-full space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Icon size={18} strokeWidth={1.75} className={active ? 'text-foreground' : 'text-fg-dim'} />
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
                      <p className="text-[11px] text-fg-dim">{active ? t('models.activeNow') : t('models.clickToSwitch')}</p>
                    </div>
                  </div>
                  {active && (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FF5722] text-white">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-fg-dim">{desc}</p>

                <ul className="space-y-1.5 pt-1 text-xs text-fg-secondary">
                  {features.map((feat) => (
                    <li key={feat} className="flex items-center gap-2">
                      <span className="h-1 w-1 rounded-full bg-foreground/40" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </button>
          );
        })}
      </section>

      <Drawer
        isOpen={Boolean(confirmMode && targetModel)}
        onClose={() => { if (!saving) { setConfirmMode(null); setConvertExisting(false); } }}
        title={t('switchModal.title')}
        subtitle={targetModel ? `${currentModel.title} → ${targetModel.title}` : undefined}
        icon={<ArrowLeftRight className="text-fg-secondary" size={20} />}
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => { setConfirmMode(null); setConvertExisting(false); }}
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground disabled:opacity-50"
            >
              {tCommon('cancel')}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleConfirm()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#E64D1F] disabled:opacity-50"
            >
              {saving ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <>
                  {t('switchModal.confirm')}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </>
              )}
            </button>
          </div>
        }
      >
        {targetModel && (
          <div className="flex flex-col gap-8 font-sans">
            <section className="border-b border-foreground/[0.07] pb-5">
              <div className="flex items-center gap-3">
                <TargetIcon size={18} strokeWidth={1.75} className="shrink-0 text-fg-secondary" />
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-fg-body">{targetModel.title}</h2>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-fg-dim">{targetModel.desc}</p>
                </div>
              </div>
            </section>

            <section className="space-y-6">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
                  {t('switchModal.summaryHeading')}
                </p>
                <div className="mt-4 space-y-3">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-fg-subtle">{t('switchModal.currentLabel')}</span>
                    <span className="font-medium text-fg-secondary">{currentModel.title}</span>
                  </div>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-fg-subtle">{t('switchModal.targetLabel')}</span>
                    <span className="font-semibold text-foreground">{targetModel.title}</span>
                  </div>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-fg-subtle">{t('switchModal.affectedLabel')}</span>
                    <span className="font-semibold text-foreground tabular-nums">{affectedServers}</span>
                  </div>
                </div>
              </div>

              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
                  {t('switchModal.includedHeading')}
                </p>
                <ul className="mt-3 space-y-2 text-[13px] text-fg-secondary">
                  {targetModel.features.map((feat) => (
                    <li key={feat} className="flex items-center gap-2.5">
                      <Check size={13} className="shrink-0 text-fg-dim" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-line-subtle bg-surface-4 px-4 py-1">
                <ToggleSwitch
                  label={confirmMode === 'hourly' ? t('switchModal.convertLabel') : t('switchModal.convertClassicLabel')}
                  description={confirmMode === 'hourly' ? t('switchModal.convertDesc') : t('switchModal.convertClassicDesc')}
                  checked={convertExisting}
                  onChange={setConvertExisting}
                />
              </div>

              <div className="flex items-start gap-2 text-fg-faint">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500/80" />
                <p className="text-[11px] leading-relaxed">
                  {confirmMode === 'hourly' ? t('switchModal.warnHourly') : t('switchModal.warnClassic')}
                </p>
              </div>
            </section>
          </div>
        )}
      </Drawer>
    </div>
  );
}

function KpiCell({ icon: Icon, label, value }: { icon: typeof Layers; label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 border-b border-foreground/[0.06] px-3.5 py-3.5 odd:border-e [&:nth-last-child(-n+2)]:border-b-0 sm:px-5 sm:py-4 lg:border-b-0 lg:border-e lg:last:border-e-0">
      <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-fg-dim truncate">
        <Icon size={12} className="shrink-0" /> <span className="truncate">{label}</span>
      </span>
      <span className="truncate text-base sm:text-lg font-semibold text-foreground tabular-nums">{value}</span>
    </div>
  );
}
