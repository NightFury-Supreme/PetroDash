'use client';

import React, { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRightLeft } from 'lucide-react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import type { CheckoutCurrencyOption, CheckoutCurrencyQuote } from '@/hooks/useCheckoutCurrency';

interface CurrencySelectorProps {
  currencies: CheckoutCurrencyOption[];
  selectedCurrency: string;
  baseCurrency: string;
  quote: CheckoutCurrencyQuote;
  quoteLoading?: boolean;
  disabled?: boolean;
  onChange: (code: string) => void;
}

export function CurrencySelector({
  currencies,
  selectedCurrency,
  baseCurrency,
  quote,
  quoteLoading = false,
  disabled = false,
  onChange,
}: CurrencySelectorProps) {
  const t = useTranslations('Shop.currency');
  const selectOptions = useMemo(
    () =>
      currencies.map((c) => ({
        value: c.code,
        label: (
          <span className="flex w-full items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <span className="font-medium text-foreground">{c.code}</span>
              <span className="text-fg-dim">{c.symbol}</span>
            </span>
            <span className="truncate text-xs text-fg-faint">{c.name}</span>
          </span>
        ),
      })),
    [currencies]
  );

  if (currencies.length <= 1) return null;

  const isConverted = selectedCurrency !== baseCurrency;
  const sourceLabel =
    quote.rateSource === 'manual'
      ? t('sourceManual')
      : quote.rateSource === 'live'
        ? t('sourceLive')
        : t('sourceBase');

  const rateDecimals = quote.effectiveRate < 1 ? 4 : quote.effectiveRate >= 100 ? 2 : 4;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
          {t('label')}
        </span>
        {isConverted && (
          <span className="inline-flex items-center gap-1 text-[11px] text-fg-subtle transition-opacity duration-200">
            <ArrowRightLeft size={11} className="text-fg-faint" />
            {sourceLabel}
          </span>
        )}
      </div>
      <SelectDropdown
        value={selectedCurrency}
        onChange={onChange}
        disabled={disabled}
        options={selectOptions}
        className="w-full"
        buttonClassName="h-11 px-3.5 text-sm bg-surface-4 border border-line-subtle text-foreground hover:bg-surface-3 hover:border-line-focus transition-colors"
        menuClassName="bg-surface-1 border border-line-subtle max-h-[240px]"
        renderSelected={(opt) => opt?.label ?? selectedCurrency}
      />
      {isConverted && (
        <p className={`text-[11px] tabular-nums text-fg-subtle transition-opacity duration-200 ${quoteLoading ? 'opacity-60' : 'opacity-100'}`}>
          {t('liveRate', {
            base: baseCurrency,
            rate: quote.effectiveRate.toFixed(rateDecimals),
            target: selectedCurrency,
          })}
          {quote.markupPercent > 0 ? ` · ${t('markupHint', { percent: quote.markupPercent })}` : ''}
        </p>
      )}
    </div>
  );
}
