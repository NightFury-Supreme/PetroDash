export interface LegalResponse {
  type: 'terms' | 'privacy';
  siteName: string;
  siteIcon: string;
  content: string;
  updatedAt: string | null;
  source?: 'custom' | 'default';
  requestedLocale?: string;
  resolvedLocale?: string;
  isFallbackLocale?: boolean;
}
