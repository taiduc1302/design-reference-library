/** Synthetic fixtures for the Trade Tower adaptation. All names and numbers are fictional. */
import { FLAG_VELORIA, FLAG_NORDHAVEN } from '../peaches-kpi-row/fixtures.mjs';

const exporters = [
  { name: 'Veloria', valueUsd: 1_080_000_000, quantityTonnes: 690_900 },
  { name: 'Ostrel', valueUsd: 251_300_000, quantityTonnes: 214_000 },
  { name: 'Sundar', valueUsd: 176_200_000, quantityTonnes: 120_400 },
  { name: 'Marisol', valueUsd: 160_000_000, quantityTonnes: 131_000 },
  { name: 'Calvera', valueUsd: 120_000_000, quantityTonnes: 168_000 },
  { name: 'Brevania', valueUsd: 98_500_000, quantityTonnes: 71_000 },
  { name: 'Lusmark', valueUsd: 87_000_000, quantityTonnes: 66_000 },
  { name: 'Tarrow', valueUsd: 64_200_000, quantityTonnes: 49_000 },
  { name: 'Eskadia', valueUsd: 51_900_000, quantityTonnes: 38_000 },
];
const importers = [
  { name: 'Nordhaven', valueUsd: 431_000_000, quantityTonnes: 288_000 },
  { name: 'Kesselberg', valueUsd: 233_600_000, quantityTonnes: 190_000 },
  { name: 'Ardenne', valueUsd: 187_400_000, quantityTonnes: 151_000 },
  { name: 'Corvelle', valueUsd: 166_000_000, quantityTonnes: 120_000 },
  { name: 'Halden', valueUsd: 142_500_000, quantityTonnes: 101_000 },
  { name: 'Mirova', valueUsd: 120_300_000, quantityTonnes: 90_000 },
];

export const BASE_TOWER = Object.freeze({
  flow: 'export',
  globalProductionTonnes: 26_480_000,
  globalExportTonnes: 1_950_000,
  globalImportTonnes: 1_959_000,
  producers: [
    { name: 'Calvera', productionTonnes: 16_700_000, exportTonnes: 168_000 },
    { name: 'Veloria', productionTonnes: 1_380_000, exportTonnes: 690_900 },
    { name: 'Ostrel', productionTonnes: 970_000, exportTonnes: 214_000 },
    { name: 'Marisol', productionTonnes: 1_010_000, exportTonnes: 131_000 },
    { name: 'Sundar', productionTonnes: 640_000, exportTonnes: 120_400 },
  ],
  exporters,
  importers,
});

export const TOWER_STATES = Object.freeze({
  importFlow: { ...BASE_TOWER, flow: 'import' },
  withFlags: {
    ...BASE_TOWER,
    exporters: [{ ...exporters[0], flagUrl: FLAG_VELORIA }, ...exporters.slice(1)],
    importers: [{ ...importers[0], flagUrl: FLAG_NORDHAVEN }, ...importers.slice(1)],
  },
  singleCountry: { ...BASE_TOWER, selectedCountry: { name: 'Marisol', productionTonnes: 1_010_000 } },
  longLabels: {
    ...BASE_TOWER,
    producers: [{ name: 'The Federated Lowland Provinces of Calvera', productionTonnes: 16_700_000, exportTonnes: 168_000 }, ...BASE_TOWER.producers.slice(1)],
    exporters: [{ ...exporters[0], name: 'United Commonwealth of Veloria' }, ...exporters.slice(1)],
  },
});
