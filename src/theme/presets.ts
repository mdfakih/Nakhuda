import { CHART_PICKS, type Picks } from './palette';

export interface Preset {
  readonly name: string;
  readonly picks: Picks;
}

/** Tests make sure that none of these has to be corrected before it can be read. */
export const PRESETS: readonly Preset[] = [
  { name: 'Original', picks: CHART_PICKS },
  { name: 'Monsoon', picks: { land: '#cfdcc4', water: '#93c2cd', ink: '#0c2826', mark: '#9c3417' } },
  { name: 'Terracotta', picks: { land: '#ecb08c', water: '#f6dcc0', ink: '#3a1512', mark: '#0b4f56' } },
  { name: 'Indigo', picks: { land: '#ebe5d6', water: '#a9bce0', ink: '#1b1f52', mark: '#a3231b' } },
  { name: 'Marble', picks: { land: '#f1efea', water: '#cdd3d6', ink: '#17181a', mark: '#a3201a' } },
  { name: 'Rosewater', picks: { land: '#f4c9c4', water: '#d9b6d3', ink: '#3a0f2b', mark: '#8f1146' } },
  { name: 'Blueprint', picks: { land: '#134074', water: '#1f5c9a', ink: '#081d38', mark: '#ffc857' } },
  { name: 'Lamplight', picks: { land: '#211f2b', water: '#33475a', ink: '#0d0c13', mark: '#ff9a56' } },
];
