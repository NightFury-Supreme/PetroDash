'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import type { PaymentGatewayId } from './usePaymentGateways';

export interface CheckoutCurrencyOption {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  rate: number;
  effectiveRate: number;
  rateSource: 'base' | 'manual' | 'live';
  gateways: PaymentGatewayId[];
}

export interface CheckoutCurrencyOptionsResponse {
  enabled: boolean;
  baseCurrency: string;
  suggestedCurrency: string;
  preferredCurrency?: string | null;
  countryDetection: boolean;
  markupPercent: number;
  roundingMode: 'standard' | 'nearest_integer' | 'ending_99';
  ratesUpdatedAt: string | null;
  ratesSource: string;
  currencies: CheckoutCurrencyOption[];
}

export interface CheckoutCurrencyQuote {
  baseAmount: number;
  baseCurrency: string;
  chargedAmount: number;
  chargedCurrency: string;
  exchangeRate: number;
  effectiveRate: number;
  markupPercent: number;
  roundingMode: string;
  rateSource: 'base' | 'manual' | 'live';
  rateUpdatedAt: string | null;
  decimals: number;
  gateways: PaymentGatewayId[];
}

const STORAGE_KEY = 'petrodash_checkout_currency';
const OPTIONS_CACHE_KEY = 'petrodash_currency_options';
const OPTIONS_TTL_MS = 2 * 60 * 1000;
const SELECT_EVENT = 'currency:select';
const REFRESH_EVENT = 'currency:options:refresh';

let cachedOptions: CheckoutCurrencyOptionsResponse | null = null;
let cachedOptionsAt = 0;
let inFlightOptions: Promise<CheckoutCurrencyOptionsResponse | null> | null = null;

function readPersistedOptions(): CheckoutCurrencyOptionsResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(OPTIONS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: CheckoutCurrencyOptionsResponse };
    if (parsed?.savedAt && Date.now() - parsed.savedAt < OPTIONS_TTL_MS && Array.isArray(parsed.data?.currencies)) {
      return parsed.data;
    }
    sessionStorage.removeItem(OPTIONS_CACHE_KEY);
  } catch {
    return null;
  }
  return null;
}

function writePersistedOptions(data: CheckoutCurrencyOptionsResponse): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(OPTIONS_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    return;
  }
}

export function invalidateCheckoutCurrencyCache(): void {
  cachedOptions = null;
  cachedOptionsAt = 0;
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem(OPTIONS_CACHE_KEY);
    } catch {
      void 0;
    }
    window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
  }
}

async function loadCurrencyOptions(force = false): Promise<CheckoutCurrencyOptionsResponse | null> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  if (!force && !token && cachedOptions && Date.now() - cachedOptionsAt < OPTIONS_TTL_MS) {
    return cachedOptions;
  }
  if (!force && !token && !cachedOptions) {
    const persisted = readPersistedOptions();
    if (persisted) {
      cachedOptions = persisted;
      cachedOptionsAt = Date.now();
      return persisted;
    }
  }
  if (inFlightOptions) return inFlightOptions;
  inFlightOptions = (async () => {
    try {
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetchWithRetry(createApiUrl('/api/currency/options').toString(), { cache: 'no-store', headers });
      if (!res.ok) return cachedOptions;
      const data = (await res.json()) as CheckoutCurrencyOptionsResponse;
      if (!data || !Array.isArray(data.currencies)) return cachedOptions;
      cachedOptions = data;
      cachedOptionsAt = Date.now();
      if (!token) writePersistedOptions(data);
      return data;
    } catch (err) {
      console.warn('Failed to load checkout currencies:', err);
      return cachedOptions;
    } finally {
      inFlightOptions = null;
    }
  })();
  return inFlightOptions;
}

function pickInitialCurrency(data: CheckoutCurrencyOptionsResponse | null, fallbackCurrency: string): string {
  if (!data) return fallbackCurrency || 'USD';
  const saved = typeof window !== 'undefined' ? (localStorage.getItem(STORAGE_KEY) || '').toUpperCase() : '';
  const codes = data.currencies.map((c) => c.code);
  if (codes.includes(saved)) return saved;
  if (data.preferredCurrency && codes.includes(data.preferredCurrency)) return data.preferredCurrency;
  if (codes.includes(data.suggestedCurrency)) return data.suggestedCurrency;
  if (codes.includes(data.baseCurrency)) return data.baseCurrency;
  return codes[0] || fallbackCurrency || 'USD';
}

export function formatCheckoutAmount(amount: number, decimals = 2): string {
  const num = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return num.toFixed(Math.max(0, Math.min(3, decimals)));
}

export function convertCheckoutPrice(amount: number, quote: CheckoutCurrencyQuote): number {
  const base = Number(amount);
  if (!Number.isFinite(base) || base <= 0) return 0;
  if (quote.chargedCurrency === quote.baseCurrency) return base;
  const raw = base * (quote.effectiveRate || 1);
  if (quote.roundingMode === 'nearest_integer') return Math.round(raw);
  if (quote.roundingMode === 'ending_99') return Math.max(0, Math.floor(raw) + (quote.decimals === 0 ? 0 : 0.99));
  const factor = 10 ** Math.max(0, Math.min(3, quote.decimals));
  return Math.round((raw + Number.EPSILON) * factor) / factor;
}

export function useCheckoutCurrency(isOpen: boolean, baseAmount: number, fallbackCurrency: string) {
  const [options, setOptions] = useState<CheckoutCurrencyOptionsResponse | null>(() => cachedOptions);
  const [optionsLoaded, setOptionsLoaded] = useState<boolean>(() => cachedOptions !== null);
  const [selectedCurrency, setSelectedCurrencyState] = useState<string>(() => pickInitialCurrency(cachedOptions, fallbackCurrency));
  const [quote, setQuote] = useState<CheckoutCurrencyQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const syncOptions = (force: boolean) => {
      void loadCurrencyOptions(force).then((data) => {
        if (!active) return;
        if (data) {
          setOptions(data);
          setSelectedCurrencyState((prev) => {
            const codes = data.currencies.map((c) => c.code);
            if (prev && codes.includes(prev)) return prev;
            return pickInitialCurrency(data, fallbackCurrency);
          });
        }
        setOptionsLoaded(true);
      });
    };

    if (isOpen) syncOptions(true);

    const onSelect = (e: Event) => {
      const code = (e as CustomEvent<{ currency?: string }>).detail?.currency;
      if (code && active) setSelectedCurrencyState(code.toUpperCase());
    };
    const onRefresh = () => {
      if (active) syncOptions(true);
    };

    window.addEventListener(SELECT_EVENT, onSelect);
    window.addEventListener(REFRESH_EVENT, onRefresh);
    return () => {
      active = false;
      window.removeEventListener(SELECT_EVENT, onSelect);
      window.removeEventListener(REFRESH_EVENT, onRefresh);
    };
  }, [isOpen, fallbackCurrency]);

  const setSelectedCurrency = useCallback((code: string) => {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return;
    setSelectedCurrencyState(normalized);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, normalized);
      window.dispatchEvent(new CustomEvent(SELECT_EVENT, { detail: { currency: normalized } }));
    }
  }, []);

  const baseCurrency = options?.baseCurrency || fallbackCurrency || 'USD';
  const activeCurrency = selectedCurrency || baseCurrency;

  useEffect(() => {
    if (!isOpen || !options) return;
    if (!Number.isFinite(baseAmount) || baseAmount < 0) return;
    let active = true;
    void (async () => {
      try {
        const url = createApiUrl(`/api/currency/quote?amount=${encodeURIComponent(String(baseAmount))}&currency=${encodeURIComponent(activeCurrency)}`).toString();
        const res = await fetchWithRetry(url, { cache: 'no-store' });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          const code = typeof errBody?.error === 'string' ? errBody.error : 'ERR_CURRENCY_UNAVAILABLE';
          if (active) setQuoteError(code);
          return;
        }
        const data = (await res.json()) as CheckoutCurrencyQuote;
        if (active && data && data.chargedCurrency) {
          setQuote(data);
          setQuoteError(null);
        }
      } catch (err) {
        console.warn('Failed to fetch currency quote:', err);
        if (active) setQuoteError('ERR_CURRENCY_UNAVAILABLE');
      }
    })();
    return () => {
      active = false;
    };
  }, [isOpen, options, baseAmount, activeCurrency]);

  const selectedOption = useMemo(
    () => options?.currencies.find((c) => c.code === activeCurrency) || null,
    [options, activeCurrency]
  );

  const loading = isOpen && !optionsLoaded;
  const quoteMatches = Boolean(quote && quote.chargedCurrency === activeCurrency && Math.abs(quote.baseAmount - baseAmount) < 0.005);
  const quoteLoading = isOpen && Boolean(options) && !quoteMatches;

  const displayQuote = useMemo<CheckoutCurrencyQuote>(() => {
    if (quoteMatches && quote) return quote;
    const rate = selectedOption?.rate ?? 1;
    const effectiveRate = selectedOption?.effectiveRate ?? 1;
    const decimals = selectedOption?.decimals ?? 2;
    const factor = 10 ** decimals;
    const chargedAmount = Math.round(((baseAmount * effectiveRate) + Number.EPSILON) * factor) / factor;
    return {
      baseAmount,
      baseCurrency,
      chargedAmount,
      chargedCurrency: activeCurrency,
      exchangeRate: rate,
      effectiveRate,
      markupPercent: activeCurrency === baseCurrency ? 0 : (options?.markupPercent ?? 0),
      roundingMode: options?.roundingMode ?? 'standard',
      rateSource: selectedOption?.rateSource ?? 'base',
      rateUpdatedAt: options?.ratesUpdatedAt ?? null,
      decimals,
      gateways: selectedOption?.gateways ?? [],
    };
  }, [quoteMatches, quote, activeCurrency, baseAmount, baseCurrency, options, selectedOption]);

  return {
    options,
    loading,
    baseCurrency,
    selectedCurrency: activeCurrency,
    setSelectedCurrency,
    quote: displayQuote,
    quoteLoading,
    quoteError,
    compatibleGateways: selectedOption?.gateways ?? null,
    isConverted: activeCurrency !== baseCurrency,
    multiCurrencyEnabled: Boolean(options?.enabled && options.currencies.length > 1),
  };
}
