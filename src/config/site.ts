export const SITE_CONFIG = {
  brandName: 'LotMetric',
  domain: 'lotmetric.app',
  contactEmail: 'hello@lotmetric.app',
  defaultInstrumentId: 'EURUSD',
  defaultAccountCurrency: 'USD',
  defaultBalance: '100000',
  defaultRiskPercent: '2',
  riskPresets: ['0.5', '1', '2', '3'] as const,
  rrPresets: ['1', '1.5', '2', '3', '5'] as const,
};
