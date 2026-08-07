/**
 * Pure weekly cannabis review aggregation.
 *
 * Accepts preloaded dose pages plus injected dependencies only; no Dataview
 * queries or DOM work happens here.
 *
 * @module
 */

export function cannabisFlowerTotalInRange({
  dosePages,
  dates,
  derive,
  startISO,
  endISO,
}) {
  const pages = Array.isArray(dosePages) ? dosePages : [];
  const dateOf = dates && typeof dates.pageDateISO === "function"
    ? (page) => dates.pageDateISO(page)
    : () => null;
  const contribution = derive && typeof derive.cannabisCapContribution === "function"
    ? (page) => derive.cannabisCapContribution(page)
    : () => 0;

  let total = 0;
  for (const page of pages) {
    const dayISO = dateOf(page);
    if (!dayISO || dayISO < startISO || dayISO > endISO) continue;
    total += contribution(page);
  }

  return total;
}

export function cannabisFlowerTotalsByWindow({
  dosePages,
  dates,
  derive,
  windows,
}) {
  const pages = Array.isArray(dosePages) ? dosePages : [];
  const safeWindows = Array.isArray(windows) ? windows : [];
  const dateOf = dates && typeof dates.pageDateISO === "function"
    ? (page) => dates.pageDateISO(page)
    : () => null;
  const contribution = derive && typeof derive.cannabisCapContribution === "function"
    ? (page) => derive.cannabisCapContribution(page)
    : () => 0;

  const totals = safeWindows.map(() => 0);

  for (const page of pages) {
    const dayISO = dateOf(page);
    if (!dayISO) continue;

    for (let wi = 0; wi < safeWindows.length; wi += 1) {
      const window = safeWindows[wi];
      if (!window?.start || !window?.end) continue;
      if (dayISO < window.start || dayISO > window.end) continue;
      totals[wi] += contribution(page);
      break;
    }
  }

  return totals;
}


export function buildYearlyCannabisReview({
  dosePages,
  dates,
  derive,
  yearStartISO,
  yearEndISO,
  months,
  flowerCapG,
}) {
  const pages = Array.isArray(dosePages) ? dosePages : [];
  const yearlyMonths = Array.isArray(months) ? months : [];
  const flowerCap = typeof flowerCapG === "number" ? flowerCapG : 60;

  const monthlyFlower = new Array(12).fill(0);
  let flowerYearG = 0;
  let sessions = 0;

  for (const page of pages) {
    const dayISO = dates.pageDateISO(page);
    if (!dayISO || dayISO < yearStartISO || dayISO > yearEndISO) continue;
    const contrib = derive.cannabisCapContribution(page);
    const monthIdx = parseInt(dayISO.slice(5, 7), 10) - 1;
    if (monthIdx >= 0 && monthIdx < monthlyFlower.length) monthlyFlower[monthIdx] += contrib;
    flowerYearG += contrib;
    sessions += 1;
  }

  if (flowerYearG <= 0 && sessions <= 0) return null;

  const monthsWithData = monthlyFlower.filter((g) => g > 0);
  const avgMonthlyG = monthsWithData.length
    ? monthsWithData.reduce((a, b) => a + b, 0) / monthsWithData.length : 0;
  const capMonths = monthlyFlower.filter((g) => g > flowerCap).length;

  let peakMonth = null;
  let peakVal = 0;
  for (let m = 0; m < 12; m += 1) {
    if (monthlyFlower[m] > peakVal) {
      peakVal = monthlyFlower[m];
      peakMonth = m;
    }
  }

  return {
    flowerYearG,
    sessions,
    avgMonthlyG,
    capMonths,
    peakMonth: peakMonth !== null
      ? { month: peakMonth, label: yearlyMonths[peakMonth]?.short || yearlyMonths[peakMonth]?.label || String(peakMonth + 1), grams: peakVal }
      : null,
    monthlyFlower,
    flowerCap,
  };
}

export function buildMonthlyCannabisReview({
  dosePages,
  dates,
  derive,
  refISO,
  weeks,
  allowanceCycleEndDay,
  flowerCapG,
}) {
  const pages = Array.isArray(dosePages) ? dosePages : [];
  const monthWeeks = Array.isArray(weeks) ? weeks : [];
  const flowerCap = typeof flowerCapG === "number" ? flowerCapG : 60;
  const allowancePeriod = dates.allowancePeriod(refISO, allowanceCycleEndDay);

  const perWeekGrams = monthWeeks.map(() => 0);
  const perWeekSessions = monthWeeks.map(() => 0);
  let flowerMonthG = 0;

  for (const page of pages) {
    const dayISO = dates.pageDateISO(page);
    if (!dayISO || dayISO < allowancePeriod.start || dayISO > allowancePeriod.end) continue;
    const contrib = derive.cannabisCapContribution(page);
    flowerMonthG += contrib;
    for (let wi = 0; wi < monthWeeks.length; wi += 1) {
      if (dayISO >= monthWeeks[wi].start && dayISO <= monthWeeks[wi].end) {
        perWeekGrams[wi] += contrib;
        perWeekSessions[wi] += 1;
        break;
      }
    }
  }

  if (flowerMonthG <= 0 && !perWeekSessions.some((s) => s > 0)) return null;

  const perWeek = monthWeeks.map((wk, wi) => ({
    start: wk.start,
    end: wk.end,
    flowerG: perWeekGrams[wi],
    sessions: perWeekSessions[wi],
  }));

  const periodStartMs = Date.parse(`${allowancePeriod.start}T00:00:00`);
  const periodEndMs = Date.parse(`${allowancePeriod.end}T00:00:00`);
  const periodDays = Math.max(1, Math.floor((periodEndMs - periodStartMs) / 86400000) + 1);
  const daysElapsed = Math.max(1, Math.floor((Date.parse(`${refISO}T00:00:00`) - periodStartMs) / 86400000) + 1);
  const projected = flowerMonthG > 0 ? (flowerMonthG / daysElapsed) * periodDays : 0;

  return {
    perWeek,
    flowerMonthG,
    flowerCap,
    monthPct: flowerCap > 0 ? (flowerMonthG / flowerCap) * 100 : null,
    projected,
    pace: projected <= flowerCap ? "on track" : "over pace",
    dayOfMonth: daysElapsed,
    allowancePeriod,
  };
}

export function buildCannabisReview({
  dosePages,
  dates,
  derive,
  refISO,
  weekStartISO,
  weekEndISO,
  allowanceCycleEndDay,
  flowerCapG,
}) {
  const pages = Array.isArray(dosePages) ? dosePages : [];
  const flowerCap = typeof flowerCapG === "number" ? flowerCapG : 60;
  const allowancePeriod = dates.allowancePeriod(refISO, allowanceCycleEndDay);

  const perDayFlower = new Map();
  let flowerWeekG = 0;
  let weekSessions = 0;
  let flowerMonthG = 0;

  for (const page of pages) {
    const dayISO = dates.pageDateISO(page);
    if (!dayISO) continue;
    const contrib = derive.cannabisCapContribution(page);
    if (dayISO >= allowancePeriod.start && dayISO <= allowancePeriod.end) flowerMonthG += contrib;
    if (dayISO >= weekStartISO && dayISO <= weekEndISO) {
      perDayFlower.set(dayISO, (perDayFlower.get(dayISO) || 0) + contrib);
      flowerWeekG += contrib;
      weekSessions += 1;
    }
  }

  if (flowerMonthG <= 0 && weekSessions <= 0) return null;

  const weekDays = [];
  const startMs = Date.parse(`${weekStartISO}T00:00:00`);
  for (let i = 0; i < 7; i += 1) {
    const current = new Date(startMs + (i * 86400000));
    const year = current.getFullYear();
    const month = String(current.getMonth() + 1).padStart(2, "0");
    const day = String(current.getDate()).padStart(2, "0");
    weekDays.push(`${year}-${month}-${day}`);
  }

  const row = weekDays.map((dayISO) => {
    if (dayISO > refISO) return { date: dayISO, kind: "future", value: null };
    return { date: dayISO, kind: "actual", value: perDayFlower.get(dayISO) || 0 };
  });

  const periodStartMs = Date.parse(`${allowancePeriod.start}T00:00:00`);
  const periodEndMs = Date.parse(`${allowancePeriod.end}T00:00:00`);
  const periodDays = Math.max(1, Math.floor((periodEndMs - periodStartMs) / 86400000) + 1);
  const daysElapsed = Math.max(1, Math.floor((Date.parse(`${refISO}T00:00:00`) - periodStartMs) / 86400000) + 1);
  const projected = flowerMonthG > 0 ? (flowerMonthG / daysElapsed) * periodDays : 0;

  return {
    row,
    flowerWeekG,
    weekSessions,
    flowerMonthG,
    flowerCap,
    monthPct: flowerCap > 0 ? (flowerMonthG / flowerCap) * 100 : null,
    projected,
    pace: projected <= flowerCap ? "on track" : "over pace",
    dayOfMonth: daysElapsed,
    allowancePeriod,
  };
}
