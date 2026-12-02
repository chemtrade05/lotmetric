export interface PropStarterPreset {
  id: string;
  name: string;
  brokerTag: string;
  descRu: string;
  descEn: string;
  accountCurrency: string;
  accountBalance: string;
  riskMode: 'percent' | 'money';
  riskValue: string;
  dailyDrawdownPct: string;
  initialSpecs: Array<{
    instrumentId: string;
    contractSize: string;
    pipSize: string;
    priceDecimals?: number;
  }>;
}

export const PROP_STARTER_PRESETS: PropStarterPreset[] = [
  {
    id: 'std-100k',
    name: '100k Standard',
    brokerTag: 'Standard',
    descRu: 'Базовый пресет 100k: риск 1%, дневной лимит 5%, XAU 100 oz, индексы US30/USTEC контракт 1.',
    descEn: 'Standard 100k preset: 1% risk, 5% daily limit, XAU 100 oz, US30/USTEC contract 1.',
    accountCurrency: 'USD',
    accountBalance: '100000',
    riskMode: 'percent',
    riskValue: '1',
    dailyDrawdownPct: '5',
    initialSpecs: [
      { instrumentId: 'XAUUSD', contractSize: '100', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'US30', contractSize: '1', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'USTEC', contractSize: '1', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'US500', contractSize: '1', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'USOIL', contractSize: '100', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'NGAS', contractSize: '1000', pipSize: '0.001', priceDecimals: 3 },
    ],
  },
  {
    id: 'cons-25k',
    name: '25k Conservative',
    brokerTag: 'Conservative',
    descRu: 'Консервативный пресет: риск 0.5%, дневной лимит 5%, XAU 100 oz, индексы контракт 1.',
    descEn: 'Conservative 0.5% risk preset, 5% daily risk threshold, XAU 100 oz, index contract 1.',
    accountCurrency: 'USD',
    accountBalance: '25000',
    riskMode: 'percent',
    riskValue: '0.5',
    dailyDrawdownPct: '5',
    initialSpecs: [
      { instrumentId: 'XAUUSD', contractSize: '100', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'US30', contractSize: '1', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'USTEC', contractSize: '1', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'DE40', contractSize: '1', pipSize: '0.01', priceDecimals: 2 },
    ],
  },
  {
    id: 'idx10-50k',
    name: '50k Index 10x',
    brokerTag: 'Index 10x',
    descRu: 'Пресет 50k с множителем контракта 10 на индексах US30/USTEC/US500 и лимитом 5%/день.',
    descEn: '50k preset with 10-unit index contracts on US30/USTEC/US500 and 5% daily threshold.',
    accountCurrency: 'USD',
    accountBalance: '50000',
    riskMode: 'percent',
    riskValue: '1',
    dailyDrawdownPct: '5',
    initialSpecs: [
      { instrumentId: 'XAUUSD', contractSize: '100', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'US30', contractSize: '10', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'USTEC', contractSize: '10', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'US500', contractSize: '10', pipSize: '0.01', priceDecimals: 2 },
    ],
  },
  {
    id: 'comm-10k',
    name: '10k Commodities',
    brokerTag: 'Commodities',
    descRu: 'Пресет 10k с риском 1.5%: XAU 100 oz, нефть 1 000 барр., газ 10 000 MMBtu.',
    descEn: '10k preset with 1.5% risk: XAU 100 oz, Oil 1,000 bbl, NGAS 10,000 MMBtu.',
    accountCurrency: 'USD',
    accountBalance: '10000',
    riskMode: 'percent',
    riskValue: '1.5',
    dailyDrawdownPct: '',
    initialSpecs: [
      { instrumentId: 'XAUUSD', contractSize: '100', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'USOIL', contractSize: '1000', pipSize: '0.01', priceDecimals: 2 },
      { instrumentId: 'NGAS', contractSize: '10000', pipSize: '0.001', priceDecimals: 3 },
      { instrumentId: 'US30', contractSize: '1', pipSize: '0.01', priceDecimals: 2 },
    ],
  },
];
