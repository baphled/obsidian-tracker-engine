// @ts-check
/**
 * obsidian-tracker-engine — barrel / entry point.
 *
 * Re-exports all atoms, adapters, components, and widgets. Build produces three
 * output formats:
 *   - ESM  → dist/tracker-engine.mjs
 *   - CJS  → dist/tracker-engine.cjs
 *   - IIFE → dist/tracker-engine.iife.js (globalName: "TrackerEngine")
 *
 * British English throughout.
 *
 * @module
 */

// ─── Atoms ────────────────────────────────────────────────────────────────
export { ConfigDefaults } from './atoms/ConfigDefaults.js';
export { TrackerSchema } from './atoms/TrackerSchema.js';
export { TrackerFormat, renderEmptyState } from './atoms/TrackerFormat.js';
export { TrackerDates } from './atoms/TrackerDates.js';
export { CannabisDerive } from './atoms/CannabisDerive.js';
export { TrackerDerive } from './atoms/TrackerDerive.js';
export { TrackerCorrelations } from './atoms/TrackerCorrelations.js';
export { TrackerViz } from './atoms/TrackerViz.js';
export { boardCard, boardNote, boardDetails, BOARD_TONES } from './atoms/BoardCards.js';
export { fnv1a, stableStringify, contentHash } from './atoms/ContentHash.js';
export { TrackerStats } from './atoms/TrackerStats.js';
export { classify as EnergyClassifier, classify } from './atoms/EnergyClassifier.js';

// ─── Adapters ─────────────────────────────────────────────────────────────
export { ObsidianAdapter } from './adapters/ObsidianAdapter.js';
export { DataviewAdapter } from './adapters/DataviewAdapter.js';
export { FileSystemAdapter } from './adapters/FileSystemAdapter.js';

// ─── Components ───────────────────────────────────────────────────────────
export { ConfigStore } from './components/ConfigStore.js';
export { SettingsStore } from './components/SettingsStore.js';
export { ThresholdStore } from './components/ThresholdStore.js';
export { TrackerQueries } from './components/TrackerQueries.js';
export { CapturedTableComponent } from './components/CapturedTableComponent.js';
export { TrackerFiles } from './components/TrackerFiles.js';
export { TrackerModals } from './components/TrackerModals.js';
export { FileClassReader } from './components/FileClassReader.js';
export { CannabisDoseLogReader } from './components/CannabisDoseLogReader.js';
export { TrackerFieldRenderer } from './components/TrackerFieldRenderer.js';
export { TrackerView } from './components/TrackerView.js';
export { WidgetRegistry } from './components/WidgetRegistry.js';
export { CrossTrackerTimeline } from './components/CrossTrackerTimeline.js';
export { ChartHelper } from './components/ChartHelper.js';
export { DailySnapshot } from './components/DailySnapshot.js';
export { HistoryData } from './components/HistoryData.js';
export { SafeSection } from './components/SafeSection.js';
export { DashboardSection } from './components/DashboardSection.js';
export { LensController } from './components/LensController.js';
export { MobileDetection } from './components/MobileDetection.js';
export { SimpleRowView } from './components/SimpleRowView.js';
export { WidgetLoader } from './components/WidgetLoader.js';
export { TemplaterCapture } from './components/TemplaterCapture.js';

// ─── Widgets ──────────────────────────────────────────────────────────────
export { InsightsWidget } from './widgets/InsightsWidget.js';
export { CannabisCapWidget } from './widgets/CannabisCapWidget.js';
export { NewEntryButtonWidget } from './widgets/NewEntryButtonWidget.js';
export { ObservationButtonWidget } from './widgets/ObservationButtonWidget.js';
export { TodayWidget } from './widgets/TodayWidget.js';
export { RecentDaysWidget } from './widgets/RecentDaysWidget.js';
export { TrackerDashboard } from './widgets/TrackerDashboard.js';
export { ConfigEditorWidget } from './widgets/ConfigEditorWidget.js';
export { SettingsEditorWidget } from './widgets/SettingsEditorWidget.js';
export { WidgetPreset } from './widgets/WidgetPreset.js';
export { IncompleteLogsWidget } from './widgets/IncompleteLogsWidget.js';
export { ToLogCompleteWidget } from './widgets/ToLogCompleteWidget.js';
export { DayOverviewWidget } from './widgets/DayOverviewWidget.js';
export { TimelineWidget } from './widgets/TimelineWidget.js';
export { TodayBoardWidget } from './widgets/TodayBoardWidget.js';
export { WeeklyBoardWidget } from './widgets/WeeklyBoardWidget.js';
export { MonthlyBoardWidget } from './widgets/MonthlyBoardWidget.js';
export { YearlyBoardWidget } from './widgets/YearlyBoardWidget.js';
export { ForecastWidget } from './widgets/ForecastWidget.js';
export { StateComparisonWidget } from './widgets/StateComparisonWidget.js';
export { WhatHelpedWidget } from './widgets/WhatHelpedWidget.js';
export { CapacityDashboardWidget } from './widgets/CapacityDashboardWidget.js';
export { CapacityReadWidget } from './widgets/CapacityReadWidget.js';
export { AuDHDLeverageWidget } from './widgets/AuDHDLeverageWidget.js';
export { SleepCannabisCorrelationWidget } from './widgets/SleepCannabisCorrelationWidget.js';
export { QuickCaptureWidget } from './widgets/QuickCaptureWidget.js';
export { DailyLogsWidget } from './widgets/DailyLogsWidget.js';
export { RecentDosesWidget } from './widgets/RecentDosesWidget.js';
export { PhaseChecklistWidget } from './widgets/PhaseChecklistWidget.js';
export { InventoryWidget } from './widgets/InventoryWidget.js';
export { TrackerDashboardWidget } from './widgets/TrackerDashboardWidget.js';
export { WeeklyOverviewTableWidget } from './widgets/WeeklyOverviewTableWidget.js';
export { DayLensWidget } from './widgets/DayLensWidget.js';

// ─── M6.5 Power Dashboard ─────────────────────────────────────────────────
export { EnergyStripWidget } from './widgets/EnergyStripWidget.js';
export { HistoryTableWidget } from './widgets/HistoryTableWidget.js';
export { HistoryChartWidget } from './widgets/HistoryChartWidget.js';
export { HistoryLensWidget } from './widgets/HistoryLensWidget.js';
export { PowerDashboard } from './widgets/PowerDashboard.js';

// ─── Analytics ──────────────────────────────────────────────────────────
export { WeeklyReview } from './analytics/WeeklyReview.js';
export { MonthlyReview } from './analytics/MonthlyReview.js';
export { YearlyReview } from './analytics/YearlyReview.js';
export { TrackerCapacity } from './analytics/TrackerCapacity.js';
export { SpoonsMeter } from './analytics/SpoonsMeter.js';
export { SpoonsOMeterWidget } from './widgets/SpoonsOMeterWidget.js';

// ─── i18n ─────────────────────────────────────────────────────────────────
export { LocalisationAdapter } from './i18n/index.js';

// ─── Templater Helpers ───────────────────────────────────────────
export { orBlank, pickOrBlank } from './templater/helpers/null-coalesce.js';
export { withDefaultFirst } from './templater/helpers/suggester-utils.js';
export { intensityValue, energyValue } from './templater/helpers/extract-number.js';
export { yamlList } from './templater/helpers/yaml-utils.js';
export { createOptionsReader } from './templater/helpers/fc-options.js';

// ─── Templater Scaffold ──────────────────────────────────────────
export { TrackerScaffold } from './templater/scaffold/TrackerScaffold.js';

// ─── Templater Wizards ──────────────────────────────────────────
export { CannabisCascade } from './templater/wizards/cannabis/cascade-logic.js';
export { SensationLoop } from './templater/wizards/state-check/sensation-loop.js';
export { RecentDosePicker } from './templater/wizards/state-check/recent-dose-picker.js';
export { StateCheckWizard } from './templater/wizards/state-check/multi-mode.js';
export { DerivedPrompt } from './templater/wizards/shared/derived-prompt.js';

// ─── Entry Capture ──────────────────────────────────────────────────────
export { FormRenderer } from './plugin/capture/FormRenderer.js';
export { EntryWriter } from './plugin/capture/EntryWriter.js';
export { createStore } from './plugin/capture/reactive.js';
export { createSelect } from './plugin/capture/fields/selectField.js';
export { createNumber } from './plugin/capture/fields/numberField.js';
export { createText } from './plugin/capture/fields/textField.js';
export { createBoolean } from './plugin/capture/fields/booleanField.js';
export { attachOverrides } from './plugin/capture/OverrideBridge.js';
export { buildTrackerTypeList, createTrackerTypePicker, fileClassNameForTag, tagForFileClassName } from './plugin/capture/TrackerTypePicker.js';
export { RecentEntriesQuery } from './plugin/capture/RecentEntriesQuery.js';

// ─── Engine Init ─────────────────────────────────────────────────────────
export { EngineInit } from './EngineInit.js';
