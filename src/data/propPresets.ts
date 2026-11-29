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
    id: 'ftmo-100k',
    name: 'FTMO 100k',
    brokerTag: 'FTMO',
    descRu: 'Стандартные спецификации FTMO MT5: XAU 100 oz, US30/USTEC контракт 1, лимит 5%/день.',
    descEn: 'FTMO MT5 reference specs: XAU 100 oz, US30/USTEC contract 1, 5% daily loss cap.',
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
    id: 'the5ers-25k',
    name: 'The5ers 25k',
    brokerTag: 'The5ers',
    descRu: 'Консервативный риск 0.5%, лимит просадки 5%/день, индексы контракт 1.',
    descEn: 'Conservative 0.5% trade risk, 5% daily drawdown cap, index contract 1.',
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
    id: 'fundednext-50k',
    name: 'FundedNext 50k',
    brokerTag: 'FundedNext',
    descRu: 'Челлендж 50k с контрактом 10 на US30/USTEC (проверьте спецификацию MT5).',
    descEn: '50k challenge preset with 10-unit index contracts on US30/USTEC (verify in MT5).',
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
    id: 'icmarkets-raw',
    name: 'IC Markets Raw',
    brokerTag: 'IC Markets',
    descRu: 'Личный ECN-счёт: XAU 100 oz, нефть 1000 барр., газ 10 000 MMBtu.',
    descEn: 'Personal Raw ECN account: XAU 100 oz, Oil 1,000 bbl, NGAS 10,000 MMBtu.',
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
