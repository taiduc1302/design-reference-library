/**
 * Fixture for the Assisted Report port (VF-06): the author's own simulated
 * content from gusbavia/assisted-report @ 93d90e3 (MIT, Copyright (c) 2026
 * Gus Bavia) - assets/data.js (fictional company "Meridian Industries Group",
 * all figures simulated by the author), the page copy of index.html and the
 * narration script of assets/tour.js. Cue timings are the sentence cues of
 * assets/voice/*.json; durations are the lengths of the author's mp3 files
 * (frame count x 1152 / 44100 Hz, measured 2026-12-09). The audio itself is
 * not part of this repository.
 */

/* assets/data.js */
export const FIN = {
  company: 'Meridian Industries Group',
  fiscalYear: 'FY2025',
  kpi: {
    revenue:      { value: 48.2,  prefix: '$', suffix: 'B', delta: '+12.4% YoY' },
    ebitda:       { value: 11.6,  prefix: '$', suffix: 'B', delta: '24.1% margin' },
    freeCashFlow: { value: 6.8,   prefix: '$', suffix: 'B', delta: '58.6% conversion' },
    eps:          { value: 9.42,  prefix: '$', suffix: '',  delta: '+18.0% YoY', decimals: 2 },
  },
  years: ['FY21', 'FY22', 'FY23', 'FY24', 'FY25'],
  revenueByYear: [31.8, 34.9, 38.4, 42.9, 48.2],
  ebitdaByYear:  [6.7,  7.6,  8.7, 10.0, 11.6],
  marginByYear:  [21.1, 21.8, 22.7, 23.3, 24.1],
  fcfByYear:     [3.9,  4.4,  5.1,  5.9,  6.8],
  epsByYear:     [5.90, 6.62, 7.21, 7.98, 9.42],
  months: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
  revenueMonthly: [3.70, 3.75, 3.90, 3.82, 3.98, 4.12, 3.95, 4.05, 4.18, 4.02, 4.25, 4.48],
  ebitdaMonthly:  [0.82, 0.85, 0.94, 0.88, 0.96, 1.04, 0.90, 0.98, 1.05, 0.94, 1.06, 1.18],
  fcfMonthly:     [0.38, 0.52, 0.61, 0.35, 0.58, 0.72, 0.41, 0.55, 0.68, 0.44, 0.70, 0.86],
  epsTrailing:    [8.10, 8.22, 8.31, 8.28, 8.45, 8.61, 8.55, 8.74, 8.90, 8.98, 9.18, 9.42],
  quarters: [
    'Q1 21', 'Q2 21', 'Q3 21', 'Q4 21',
    'Q1 22', 'Q2 22', 'Q3 22', 'Q4 22',
    'Q1 23', 'Q2 23', 'Q3 23', 'Q4 23',
    'Q1 24', 'Q2 24', 'Q3 24', 'Q4 24',
    'Q1 25', 'Q2 25', 'Q3 25', 'Q4 25',
  ],
  revenueByQuarter: [
    7.4, 7.8, 8.1, 8.5,
    8.2, 8.6, 8.9, 9.2,
    9.0, 9.4, 9.8, 10.2,
    10.1, 10.6, 11.0, 11.2,
    11.2, 11.8, 12.4, 12.8,
  ],
  segments: [
    { name: 'Industrial Automation',     revenue: 18.6, growth: 14.2, margin: 27.8 },
    { name: 'Energy & Infrastructure',   revenue: 12.4, growth: 11.6, margin: 22.4 },
    { name: 'Digital & Cloud Services',  revenue: 9.8,  growth: 19.8, margin: 31.2 },
    { name: 'Advanced Materials',        revenue: 7.4,  growth: 3.1,  margin: 16.9 },
  ],
  regions: [
    { name: 'Americas', share: 42 },
    { name: 'EMEA',     share: 31 },
    { name: 'APAC',     share: 27 },
  ],
  aging: {
    buckets: ['Current', '1-30 days', '31-60 days', '61-90 days', '90+ days'],
    bands: ['> $5M', '$1M - $5M', '$250K - $1M', '$50K - $250K', '< $50K'],
    values: [
      [1240, 214, 42, 11, 6],
      [820,  196, 58, 22, 14],
      [346,  128, 51, 26, 19],
      [108,  74,  29, 14, 17],
      [35,   34,  13, 8,  12],
    ],
  },
  waterfall: [
    { name: 'Revenue',          value: 48.2,  type: 'total' },
    { name: 'COGS',             value: -26.9, type: 'neg' },
    { name: 'SG&A',             value: -7.1,  type: 'neg' },
    { name: 'R&D',              value: -2.6,  type: 'neg' },
    { name: 'Adj. EBITDA',      value: 11.6,  type: 'total' },
    { name: 'Working capital',  value: -0.9,  type: 'neg' },
    { name: 'Capex',            value: -2.6,  type: 'neg' },
    { name: 'Cash taxes',       value: -1.4,  type: 'neg' },
    { name: 'Interest & other', value: 0.1,   type: 'pos' },
    { name: 'Free cash flow',   value: 6.8,   type: 'total' },
  ],
};

/* index.html copy. Rich text: strings, { hl } (scroll highlight) and { strong }. */
export const COPY = {
  title: 'Meridian Industries Group · FY2025 Annual Results',
  nav: { wordmark: 'MERIDIAN', badge: 'FY2025',
    links: [['growth', 'Growth'], ['segments', 'Segments'], ['regions', 'Regions'], ['cashflow', 'Cash']] },
  hero: {
    eyebrow: 'FY2025 Annual Results',
    display: 'A record year.',
    lead: ['Revenue of ', { strong: '$48.2B' }, ', up 12.4% year on year, with margin expansion across all four operating segments.'],
    cta: 'Explore the results',
    voiceIdle: 'Guided briefing', voiceLive: 'Stop the briefing',
    tag: 'Meridian Industries Group · NYSE: MRD',
    scrollCue: 'Scroll',
    cube: [
      { label: 'Revenue', value: '$48.2B', note: '+12.4% YoY', tone: 'pos' },
      { label: 'Adj. EBITDA', value: '$11.6B', note: '24.1% margin', tone: 'pos' },
      { label: 'Free cash flow', value: '$6.8B', note: '58.6% conversion', tone: 'pos' },
      { label: 'Diluted EPS', value: '$9.42', note: '+18.0% YoY', tone: 'pos' },
    ],
  },
  kpis: [
    { key: 'revenue', label: 'Revenue', chart: 'spark-revenue' },
    { key: 'ebitda', label: 'Adj. EBITDA', chart: 'spark-ebitda' },
    { key: 'freeCashFlow', label: 'Free cash flow', chart: 'spark-fcf' },
    { key: 'eps', label: 'Diluted EPS', chart: 'spark-eps' },
  ],
  growth: {
    divider: 'Growth', eyebrow: '01 · Revenue', headline: 'Twenty consecutive quarters of top line growth.',
    body: ['Every quarter since FY2021 has closed above the last. FY2025 finished at a ', { hl: '$51.2B annualized run rate' }, ', driven by Digital and Cloud Services and a record order book in Industrial Automation.'],
    chart: { title: 'Quarterly revenue', unit: 'USD billions · FY21 to FY25' },
  },
  margin: {
    eyebrow: 'Margin discipline', headline: '300 basis points of expansion in five years.',
    body: ['Adjusted EBITDA margin reached 24.1%, the fifth consecutive year of expansion. Pricing discipline, portfolio mix and ', { hl: '$0.9B of structural cost reduction' }, ' did the work.'],
    chart: { title: 'Adj. EBITDA margin', unit: 'Percent of revenue' },
  },
  segments: {
    divider: 'Segments', eyebrow: '02 · Operating Segments', headline: 'Four engines, one operating system.',
    body: ['All four segments grew for the second year running. Digital and Cloud Services is now the ', { hl: 'margin leader at 31.2%' }, ', while Industrial Automation remains the largest contributor at $18.6B.'],
    chart: { title: 'FY25 revenue by segment', unit: 'USD billions' },
  },
  regions: {
    eyebrow: '03 · Geography', headline: 'APAC is the growth frontier.',
    body: ['The Americas remain the anchor at 42% of revenue, but ', { hl: 'APAC grew 21% year on year' }, ' and now contributes 27% of the group. Two new manufacturing hubs come online in FY2026, in Vietnam and in India.'],
    chart: { title: 'Revenue by region', unit: 'Share of FY25 revenue' },
  },
  cashflow: {
    eyebrow: '04 · Cash Flow', headline: 'From revenue to free cash.',
    body: ['The full path of the P&L in one view: $48.2B of revenue converts into ', { hl: '$6.8B of free cash flow' }, ', a 58.6% conversion rate on adjusted EBITDA.'],
    chart: { title: 'FY25 financial waterfall', unit: 'USD billions · revenue to free cash flow' },
  },
  summary: {
    eyebrow: '05 · Five-Year Summary', headline: 'The decade so far, in numbers.',
    head: ['USD billions', 'FY21', 'FY22', 'FY23', 'FY24', 'FY25', '5Y CAGR'],
    rows: [
      ['Revenue', '31.8', '34.9', '38.4', '42.9', '48.2', '+11.0%'],
      ['Adj. EBITDA', '6.7', '7.6', '8.7', '10.0', '11.6', '+14.7%'],
      ['Adj. EBITDA margin', '21.1%', '21.8%', '22.7%', '23.3%', '24.1%', '+300 bps'],
      ['Free cash flow', '3.9', '4.4', '5.1', '5.9', '6.8', '+14.9%'],
      ['Diluted EPS ($)', '5.90', '6.62', '7.21', '7.98', '9.42', '+12.4%'],
    ],
  },
  aging: {
    eyebrow: '06 · Receivables', headline: 'Aging under control.',
    body: ['$3.5B of receivables at close, a 27 day DSO. ', { hl: '90% of the book is current or under 30 days' }, ', and the residual risk concentrates in small tickets, not in the strategic accounts.'],
    chart: { title: 'AR aging · invoice value band vs days overdue', unit: 'USD millions · color = bucket risk, depth = amount' },
  },
  closing: {
    orbit: [
      { label: 'Revenue', value: '$48.2B', note: '+12.4% YoY', tone: 'pos' },
      { label: 'Capex', value: '−$2.6B', note: '5.4% of revenue', tone: 'neg' },
      { label: 'Adj. EBITDA', value: '$11.6B', note: '24.1% margin', tone: 'pos' },
      { label: 'Cash taxes', value: '−$1.4B', note: '21% effective rate', tone: 'neg' },
      { label: 'Free cash flow', value: '$6.8B', note: '58.6% conversion', tone: 'pos' },
      { label: 'Diluted EPS', value: '$9.42', note: '+18.0% YoY', tone: 'pos' },
    ],
    eyebrow: 'FY2026 Outlook', headline: 'Built for the next decade.',
    body: ['Guidance for FY2026: revenue of $52.5B to $54.0B, adjusted EBITDA margin of 24.5% or better, and free cash flow conversion above 60%.'],
    cta: 'Download the full report',
  },
  footer: ['Meridian Industries Group · FY2025 Annual Results', 'Fictional company. All data simulated for design demonstration.'],
};

/* assets/tour.js chapters + assets/voice/*.json cues + measured mp3 durations (seconds) */
export const CHAPTERS = [
  {
    "id": "hero",
    "title": "Overview",
    "target": "top",
    "text": "Here are the Meridian Industries results for fiscal twenty twenty-five. A record year: forty-eight point two billion in revenue, up twelve point four percent. Let me walk you through.",
    "detail": "The year in overview. Revenue reached forty-eight point two billion, up twelve point four percent, with growth in all four segments. Adjusted EBITDA came in at eleven point six billion, a twenty-four point one percent margin. Free cash flow reached six point eight billion, and diluted earnings per share closed at nine dollars forty-two, up eighteen percent. A record year across every headline metric.",
    "duration": 10.005,
    "cues": [
      {
        "text": "Here are the Meridian Industries results for fiscal twenty twenty-five.",
        "t0": 0,
        "t1": 3.982
      },
      {
        "text": "A record year: forty-eight point two billion in revenue, up twelve point four percent.",
        "t0": 3.982,
        "t1": 8.777
      },
      {
        "text": "Let me walk you through.",
        "t0": 8.777,
        "t1": 9.938
      }
    ],
    "detailDuration": 26.54,
    "detailCues": [
      {
        "text": "The year in overview.",
        "t0": 0,
        "t1": 1.8
      },
      {
        "text": "Revenue reached forty-eight point two billion, up twelve point four percent, with growth in all four segments.",
        "t0": 1.8,
        "t1": 9.149
      },
      {
        "text": "Adjusted EBITDA came in at eleven point six billion, a twenty-four point one percent margin.",
        "t0": 9.149,
        "t1": 14.966
      },
      {
        "text": "Free cash flow reached six point eight billion, and diluted earnings per share closed at nine dollars forty-two, up eighteen percent.",
        "t0": 14.966,
        "t1": 23.661
      },
      {
        "text": "A record year across every headline metric.",
        "t0": 23.661,
        "t1": 26.471
      }
    ]
  },
  {
    "id": "growth",
    "title": "Growth",
    "target": "chart-revenue",
    "text": "Revenue grew for the twentieth consecutive quarter. Fiscal twenty-five closed at a fifty-one point two billion annualized run rate.",
    "detail": "Growth in detail. The group has now delivered twenty consecutive quarters of top-line growth. Fiscal twenty-five closed at a fifty-one point two billion annualized run rate. The drivers were Digital and Cloud Services, and a record order book in Industrial Automation. Every quarter since fiscal twenty-one has closed above the previous one.",
    "duration": 8.098,
    "cues": [
      {
        "text": "Revenue grew for the twentieth consecutive quarter.",
        "t0": 0,
        "t1": 2.995
      },
      {
        "text": "Fiscal twenty-five closed at a fifty-one point two billion annualized run rate.",
        "t0": 2.995,
        "t1": 8.034
      }
    ],
    "detailDuration": 21.107,
    "detailCues": [
      {
        "text": "Growth in detail.",
        "t0": 0,
        "t1": 1.672
      },
      {
        "text": "The group has now delivered twenty consecutive quarters of top-line growth.",
        "t0": 1.672,
        "t1": 6.002
      },
      {
        "text": "Fiscal twenty-five closed at a fifty-one point two billion annualized run rate.",
        "t0": 6.002,
        "t1": 11.122
      },
      {
        "text": "The drivers were Digital and Cloud Services, and a record order book in Industrial Automation.",
        "t0": 11.122,
        "t1": 17.124
      },
      {
        "text": "Every quarter since fiscal twenty-one has closed above the previous one.",
        "t0": 17.124,
        "t1": 21.037
      }
    ]
  },
  {
    "id": "margin",
    "title": "Margins",
    "target": "chart-margin",
    "text": "Adjusted EBITDA margin reached twenty-four point one percent. That is five consecutive years of expansion.",
    "detail": "Margins in detail. Adjusted EBITDA margin reached twenty-four point one percent, the fifth consecutive year of expansion, and three hundred basis points gained over five years. The work came from pricing discipline, portfolio mix, and zero point nine billion of structural cost reduction.",
    "duration": 7.158,
    "cues": [
      {
        "text": "Adjusted EBITDA margin reached twenty-four point one percent.",
        "t0": 0,
        "t1": 4.365
      },
      {
        "text": "That is five consecutive years of expansion.",
        "t0": 4.365,
        "t1": 7.105
      }
    ],
    "detailDuration": 18.965,
    "detailCues": [
      {
        "text": "Margins in detail.",
        "t0": 0,
        "t1": 1.916
      },
      {
        "text": "Adjusted EBITDA margin reached twenty-four point one percent, the fifth consecutive year of expansion, and three hundred basis points gained over five years.",
        "t0": 1.916,
        "t1": 11.703
      },
      {
        "text": "The work came from pricing discipline, portfolio mix, and zero point nine billion of structural cost reduction.",
        "t0": 11.703,
        "t1": 18.901
      }
    ]
  },
  {
    "id": "segments",
    "title": "Segments",
    "target": "chart-segbars",
    "text": "All four segments grew again this year. Industrial Automation leads revenue, at eighteen point six billion. Digital and Cloud leads margin, at thirty-one point two percent.",
    "detail": "The four operating segments. Industrial Automation remains the largest, at eighteen point six billion, up fourteen point two percent, with a twenty-seven point eight percent margin. Energy and Infrastructure delivered twelve point four billion. Digital and Cloud Services grew fastest, up nineteen point eight percent, and leads margin at thirty-one point two percent. Advanced Materials added seven point four billion. All four grew for the second year running.",
    "duration": 10.971,
    "cues": [
      {
        "text": "All four segments grew again this year.",
        "t0": 0,
        "t1": 2.635
      },
      {
        "text": "Industrial Automation leads revenue, at eighteen point six billion.",
        "t0": 2.635,
        "t1": 6.966
      },
      {
        "text": "Digital and Cloud leads margin, at thirty-one point two percent.",
        "t0": 6.966,
        "t1": 10.913
      }
    ],
    "detailDuration": 29.179,
    "detailCues": [
      {
        "text": "The four operating segments.",
        "t0": 0,
        "t1": 2.125
      },
      {
        "text": "Industrial Automation remains the largest, at eighteen point six billion, up fourteen point two percent, with a twenty-seven point eight percent margin.",
        "t0": 2.125,
        "t1": 11.691
      },
      {
        "text": "Energy and Infrastructure delivered twelve point four billion.",
        "t0": 11.691,
        "t1": 15.418
      },
      {
        "text": "Digital and Cloud Services grew fastest, up nineteen point eight percent, and leads margin at thirty-one point two percent.",
        "t0": 15.418,
        "t1": 23.545
      },
      {
        "text": "Advanced Materials added seven point four billion.",
        "t0": 23.545,
        "t1": 26.831
      },
      {
        "text": "All four grew for the second year running.",
        "t0": 26.831,
        "t1": 29.118
      }
    ]
  },
  {
    "id": "regions",
    "title": "Regions",
    "target": "chart-regions",
    "text": "The Americas remain forty-two percent of revenue. APAC grew twenty-one percent, and is now twenty-seven percent of the group.",
    "detail": "Revenue by region. The Americas remain the anchor, at forty-two percent of group revenue. APAC is the growth frontier: up twenty-one percent year on year, now twenty-seven percent of the group. Two new manufacturing hubs come online in fiscal twenty-six, in Vietnam and in India.",
    "duration": 8.202,
    "cues": [
      {
        "text": "The Americas remain forty-two percent of revenue.",
        "t0": 0,
        "t1": 3.541
      },
      {
        "text": "APAC grew twenty-one percent, and is now twenty-seven percent of the group.",
        "t0": 3.541,
        "t1": 8.127
      }
    ],
    "detailDuration": 18.181,
    "detailCues": [
      {
        "text": "Revenue by region.",
        "t0": 0,
        "t1": 1.916
      },
      {
        "text": "The Americas remain the anchor, at forty-two percent of group revenue.",
        "t0": 1.916,
        "t1": 6.223
      },
      {
        "text": "APAC is the growth frontier: up twenty-one percent year on year, now twenty-seven percent of the group.",
        "t0": 6.223,
        "t1": 12.701
      },
      {
        "text": "Two new manufacturing hubs come online in fiscal twenty-six, in Vietnam and in India.",
        "t0": 12.701,
        "t1": 18.112
      }
    ]
  },
  {
    "id": "cashflow",
    "title": "Cash flow",
    "target": "chart-waterfall",
    "text": "Revenue converts into six point eight billion of free cash flow. Conversion stands at fifty-eight point six percent.",
    "detail": "The cash flow picture. Forty-eight point two billion of revenue converts into six point eight billion of free cash flow, a fifty-eight point six percent conversion rate on adjusted EBITDA. The main deductions are two point six billion of capital expenditure, and one point four billion of cash taxes, at a twenty-one percent effective rate.",
    "duration": 7.314,
    "cues": [
      {
        "text": "Revenue converts into six point eight billion of free cash flow.",
        "t0": 0,
        "t1": 4.261
      },
      {
        "text": "Conversion stands at fifty-eight point six percent.",
        "t0": 4.261,
        "t1": 7.245
      }
    ],
    "detailDuration": 20.741,
    "detailCues": [
      {
        "text": "The cash flow picture.",
        "t0": 0,
        "t1": 1.649
      },
      {
        "text": "Forty-eight point two billion of revenue converts into six point eight billion of free cash flow, a fifty-eight point six percent conversion rate on adjusted EBITDA.",
        "t0": 1.649,
        "t1": 11.273
      },
      {
        "text": "The main deductions are two point six billion of capital expenditure, and one point four billion of cash taxes, at a twenty-one percent effective rate.",
        "t0": 11.273,
        "t1": 20.666
      }
    ]
  },
  {
    "id": "summary",
    "title": "Five-year",
    "target": "chart-table",
    "text": "The five-year summary. Revenue compounding at eleven percent a year. Free cash flow at nearly fifteen.",
    "detail": "The five-year summary. Revenue has compounded at eleven percent a year since fiscal twenty-one. Adjusted EBITDA at fourteen point seven percent, with three hundred basis points of margin gained. Free cash flow compounded at nearly fifteen percent, and earnings per share at twelve point four. Five years, every line moving in the right direction.",
    "duration": 6.609,
    "cues": [
      {
        "text": "The five-year summary.",
        "t0": 0,
        "t1": 1.707
      },
      {
        "text": "Revenue compounding at eleven percent a year.",
        "t0": 1.707,
        "t1": 4.342
      },
      {
        "text": "Free cash flow at nearly fifteen.",
        "t0": 4.342,
        "t1": 6.548
      }
    ],
    "detailDuration": 21.656,
    "detailCues": [
      {
        "text": "The five-year summary.",
        "t0": 0,
        "t1": 1.718
      },
      {
        "text": "Revenue has compounded at eleven percent a year since fiscal twenty-one.",
        "t0": 1.718,
        "t1": 6.339
      },
      {
        "text": "Adjusted EBITDA at fourteen point seven percent, with three hundred basis points of margin gained.",
        "t0": 6.339,
        "t1": 12.492
      },
      {
        "text": "Free cash flow compounded at nearly fifteen percent, and earnings per share at twelve point four.",
        "t0": 12.492,
        "t1": 18.518
      },
      {
        "text": "Five years, every line moving in the right direction.",
        "t0": 18.518,
        "t1": 21.595
      }
    ]
  },
  {
    "id": "aging",
    "title": "Receivables",
    "target": "chart-aging",
    "text": "Receivables are healthy. Ninety percent of the book is under thirty days, with a twenty-seven day D S O.",
    "detail": "Receivables in detail. The book closed at three point five billion, with a twenty-seven day D S O. Ninety percent is current or under thirty days. The residual risk sits in small tickets, not in the strategic accounts. Aging is firmly under control.",
    "duration": 6.975,
    "cues": [
      {
        "text": "Receivables are healthy.",
        "t0": 0,
        "t1": 1.916
      },
      {
        "text": "Ninety percent of the book is under thirty days, with a twenty-seven day D S O.",
        "t0": 1.916,
        "t1": 6.92
      }
    ],
    "detailDuration": 16.64,
    "detailCues": [
      {
        "text": "Receivables in detail.",
        "t0": 0,
        "t1": 1.962
      },
      {
        "text": "The book closed at three point five billion, with a twenty-seven day D S O.",
        "t0": 1.962,
        "t1": 6.653
      },
      {
        "text": "Ninety percent is current or under thirty days.",
        "t0": 6.653,
        "t1": 9.799
      },
      {
        "text": "The residual risk sits in small tickets, not in the strategic accounts.",
        "t0": 9.799,
        "t1": 14.408
      },
      {
        "text": "Aging is firmly under control.",
        "t0": 14.408,
        "t1": 16.579
      }
    ]
  },
  {
    "id": "closing",
    "title": "Outlook FY26",
    "target": "closing",
    "text": "The outlook for fiscal twenty-six: up to fifty-four billion in revenue, and conversion above sixty percent. That concludes the briefing, sir. Thank you.",
    "detail": "The outlook for fiscal twenty-six. Revenue guidance of fifty-two point five to fifty-four billion. Adjusted EBITDA margin of twenty-four point five percent or better, and free cash flow conversion above sixty percent. Built for the next decade, sir.",
    "duration": 10.188,
    "cues": [
      {
        "text": "The outlook for fiscal twenty-six: up to fifty-four billion in revenue, and conversion above sixty percent.",
        "t0": 0,
        "t1": 7.338
      },
      {
        "text": "That concludes the briefing, sir.",
        "t0": 7.338,
        "t1": 9.369
      },
      {
        "text": "Thank you.",
        "t0": 9.369,
        "t1": 10.124
      }
    ],
    "detailDuration": 15.386,
    "detailCues": [
      {
        "text": "The outlook for fiscal twenty-six.",
        "t0": 0,
        "t1": 2.426
      },
      {
        "text": "Revenue guidance of fifty-two point five to fifty-four billion.",
        "t0": 2.426,
        "t1": 6.293
      },
      {
        "text": "Adjusted EBITDA margin of twenty-four point five percent or better, and free cash flow conversion above sixty percent.",
        "t0": 6.293,
        "t1": 13.607
      },
      {
        "text": "Built for the next decade, sir.",
        "t0": 13.607,
        "t1": 15.325
      }
    ]
  }
];

export const LINES = {
  "greeting": {
    "text": "Good morning, sir. Would you like the full briefing, or shall I detail a specific section?",
    "duration": 5.303,
    "cues": [
      {
        "text": "Good morning, sir.",
        "t0": 0,
        "t1": 1.37
      },
      {
        "text": "Would you like the full briefing, or shall I detail a specific section?",
        "t0": 1.37,
        "t1": 5.248
      }
    ]
  },
  "anything": {
    "text": "Anything else, sir?",
    "duration": 1.228,
    "cues": [
      {
        "text": "Anything else, sir?",
        "t0": 0,
        "t1": 1.161
      }
    ]
  }
};

/** The full input accepted by renderAssistedReport / mountAssistedReport. */
export const REPORT = { fin: FIN, copy: COPY, briefing: { chapters: CHAPTERS, lines: LINES } };
