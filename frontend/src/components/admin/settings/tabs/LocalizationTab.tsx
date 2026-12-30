import React, { useMemo } from 'react';
import { Clock } from 'lucide-react';
import { SettingsRow } from '../Shared';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { TabProps, type Settings } from '../types';
import { useLocale, useTranslations } from 'next-intl';
import { useAdminTabSettings } from '@/hooks/admin/settings';
import { AdminSettingsTabSkeleton } from '@/components/skeletons/admin/settings';

function buildTimezoneOptions(locale: string, utcLabel: string): { value: string; label: string }[] {
  const defaultOption = { value: 'UTC', label: `(UTC+00:00) ${utcLabel}` };
  try {
    const d = new Date();
    const seen = new Set<string>();
    const options: { value: string; label: string }[] = [];
    let skipped = 0;

    for (const tz of Intl.supportedValuesOf('timeZone')) {
      try {
        const offsetRaw = new Intl.DateTimeFormat(locale, { timeZone: tz, timeZoneName: 'shortOffset' })
          .formatToParts(d).find((p) => p.type === 'timeZoneName')?.value;
        const longGeneric = new Intl.DateTimeFormat(locale, { timeZone: tz, timeZoneName: 'longGeneric' })
          .formatToParts(d).find((p) => p.type === 'timeZoneName')?.value;

        if (offsetRaw && longGeneric) {
          let formattedOffset = 'UTC+00:00';
          if (offsetRaw !== 'GMT' && offsetRaw !== 'UTC') {
            const p = offsetRaw.replace(/^(GMT|UTC)/, '').split(':');
            const sign = p[0][0] === '-' ? '-' : '+';
            let hr = p[0].replace(/^[+-]/, '');
            if (hr.length === 1) hr = '0' + hr;
            const min = p[1] || '00';
            formattedOffset = `UTC${sign}${hr}:${min}`;
          }

          const label = `(${formattedOffset}) ${longGeneric}`;
          if (!seen.has(label)) {
            seen.add(label);
            options.push({ value: tz, label });
          }
        }
      } catch {
        skipped += 1;
      }
    }

    if (skipped > 0) {
      console.warn(`Skipped ${skipped} unsupported timezone entries for locale ${locale}`);
    }

    options.sort((a, b) => {
      const getMin = (label: string) => {
        const match = label.match(/UTC([+-])(\d{2}):(\d{2})/);
        if (!match) return 0;
        const mins = parseInt(match[2], 10) * 60 + parseInt(match[3], 10);
        return match[1] === '-' ? -mins : mins;
      };
      return getMin(a.label) - getMin(b.label);
    });

    return options.length > 0 ? options : [defaultOption];
  } catch (err) {
    console.warn('Failed to enumerate supported timezones:', err);
    return [defaultOption];
  }
}

const DEFAULT_LOCALIZATION_SETTINGS: Partial<Settings> = {
  localization: { currency: 'USD', timezone: 'UTC' },
};

export function LocalizationTab(props?: Partial<TabProps>) {
  const t = useTranslations('AdminSettings');
  const locale = useLocale();
  const utcLabel = t('utcDefaultTimezoneLabel');
  const timezoneOptions = useMemo(
    () => buildTimezoneOptions(locale, utcLabel),
    [locale, utcLabel]
  );

  const tabHook = useAdminTabSettings<Partial<Settings>>('localization', DEFAULT_LOCALIZATION_SETTINGS);

  const formData: Partial<Settings> = props?.formData || tabHook.formData;
  const saveSection = props?.saveSection || tabHook.saveSection;
  const loading = props?.loading ?? (tabHook.loading || tabHook.saving);

  if (!props?.formData && tabHook.loading) {
    return <AdminSettingsTabSkeleton rows={1} hasAction={false} />;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-lg font-semibold text-foreground">{t('localizationSettingsTitle')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('localizationSettingsDesc')}</p>
          </div>
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          <SettingsRow icon={<Clock />} label={t('timezone')} description={t('timezoneDesc')}>
            <SelectDropdown
              value={formData.localization?.timezone || 'UTC'}
              onChange={async (val) => {
                try {
                  await saveSection(
                    {
                      localization: {
                        currency: formData.localization?.currency || 'USD',
                        ...formData.localization,
                        timezone: val,
                      },
                    },
                    t('localizationSettingsUpdated')
                  );
                } catch (err) {
                  console.warn('Failed to update timezone setting:', err);
                }
              }}
              disabled={loading}
              options={timezoneOptions}
              className="w-full min-w-0 max-w-md"
              buttonClassName="h-[42px] px-3 sm:px-4 text-sm bg-surface-1 border border-line-subtle text-fg-secondary hover:text-foreground hover:bg-surface-3 hover:border-line-focus focus:border-line-focus transition-colors"
              menuClassName="bg-surface-1 border border-line-subtle max-h-[260px]"
            />
          </SettingsRow>
        </div>
      </section>
    </div>
  );
}
