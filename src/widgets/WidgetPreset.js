// @ts-check
/**
 * WidgetPreset — convenience factory that pre-registers all standard widgets
 * into a WidgetRegistry.
 *
 * Usage:
 *   import { WidgetPreset } from './WidgetPreset.js';
 *   const registry = WidgetPreset.create();
 *   // registry now has 'today', 'recent-days', 'insights', etc.
 *
 * British English throughout.
 *
 * @module
 */

import { WidgetRegistry } from '../components/WidgetRegistry.js';
import { TodayWidget } from './TodayWidget.js';
import { RecentDaysWidget } from './RecentDaysWidget.js';
import { InsightsWidget } from './InsightsWidget.js';
import { CannabisCapWidget } from './CannabisCapWidget.js';
import { NewEntryButtonWidget } from './NewEntryButtonWidget.js';
import { ObservationButtonWidget } from './ObservationButtonWidget.js';
import { ConfigEditorWidget } from './ConfigEditorWidget.js';
import { SettingsEditorWidget } from './SettingsEditorWidget.js';
import { RecentDosesWidget } from './RecentDosesWidget.js';
import { CapacityDashboardWidget } from './CapacityDashboardWidget.js';
import { ForecastWidget } from './ForecastWidget.js';
import { SleepCannabisCorrelationWidget } from './SleepCannabisCorrelationWidget.js';
import { StateComparisonWidget } from './StateComparisonWidget.js';
import { WhatHelpedWidget } from './WhatHelpedWidget.js';
import { InventoryWidget } from './InventoryWidget.js';
import { EnergyStripWidget } from './EnergyStripWidget.js';
import { HistoryTableWidget } from './HistoryTableWidget.js';
import { HistoryChartWidget } from './HistoryChartWidget.js';
import { WeeklyOverviewTableWidget } from './WeeklyOverviewTableWidget.js';
import { DayLensWidget } from './DayLensWidget.js';
import { HistoryLensWidget } from './HistoryLensWidget.js';
import { PowerDashboard } from './PowerDashboard.js';

export class WidgetPreset {
  /**
   * Create a new WidgetRegistry pre-populated with all standard widgets.
   *
   * @returns {WidgetRegistry}
   */
  static create() {
    const reg = new WidgetRegistry();
    reg.register('today', TodayWidget);
    reg.register('recent-days', RecentDaysWidget);
    reg.register('insights', InsightsWidget);
    reg.register('cannabis-cap', CannabisCapWidget);
    reg.register('new-entry', NewEntryButtonWidget);
    reg.register('observation', ObservationButtonWidget);
    reg.register('config-editor', ConfigEditorWidget);
    reg.register('settings-editor', SettingsEditorWidget);
    reg.register('recent-doses', RecentDosesWidget);
    reg.register('capacity-dashboard', CapacityDashboardWidget);
    reg.register('forecast', ForecastWidget);
    reg.register('sleep-cannabis-correlation', SleepCannabisCorrelationWidget);
    reg.register('state-comparison', StateComparisonWidget);
    reg.register('what-helped', WhatHelpedWidget);
    reg.register('inventory', InventoryWidget);
    reg.register('energy-strip', EnergyStripWidget);
    reg.register('history-table', HistoryTableWidget);
    reg.register('history-chart', HistoryChartWidget);
    reg.register('weekly-overview-table', WeeklyOverviewTableWidget);
    reg.register('day-lens', DayLensWidget);
    reg.register('history-lens', HistoryLensWidget);
    reg.register('power-dashboard', PowerDashboard);
    return reg;
  }
}
