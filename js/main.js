import { initTimeline } from "./timeline.js";
import { initDistribution } from "./distribution.js";
import { initSnowpack } from "./snowpack.js";

const STATIONS = {
  BWI: { annual: "data/bwi_annual.json", daily: "data/bwi_daily.json" },
  DCA: { annual: "data/dca_annual.json", daily: "data/dca_daily.json" },
};

const ERAS = [
  { id: "stat-era-1", start: 1956, end: 1980 },
  { id: "stat-era-2", start: 1981, end: 2005 },
  { id: "stat-era-3", start: 2006, end: 2024 },
];

const stationSelect = document.getElementById("station-select");
const statThreshold = document.getElementById("stat-threshold");
const presetButtons = document.querySelectorAll(".preset-btn");

const decadeASelect = document.getElementById("decade-a");
const decadeBSelect = document.getElementById("decade-b");
const snowDepthSelect = document.getElementById("snow-depth-select");
const snowDecadeSelect = document.getElementById("snow-decade-select");

let currentThreshold = -15.0;
let activeTimeline = null;
let activeDistribution = null;
let activeSnowpack = null;

function formatTemp(val) {
  const rounded = val.toFixed(1);
  return `${val < 0 ? "−" + Math.abs(Number(rounded)).toFixed(1) : rounded} °C`;
}

function formatTempF(val) {
    val = val * 9 / 5 + 32
    const rounded = val.toFixed(1);
    return `${val < 0 ? "−" + Math.abs(Number(rounded)).toFixed(1) : rounded} °F`;
}

function formatDelta(val) {
  const sign = val >= 0 ? "+" : "−";
  return `${sign}${Math.abs(val).toFixed(1)} °C`;
}

function updateStats(winters, threshold) {
  currentThreshold = threshold;
  statThreshold.textContent = formatTemp(threshold) + " (" + formatTempF(threshold) + ")";

  ERAS.forEach(({ id, start, end }) => {
    const subset = winters.filter((d) => d.winter_year >= start && d.winter_year <= end);
    const hits = subset.filter((d) => d.min_tmin <= threshold).length;
    const pct = subset.length ? Math.round((hits / subset.length) * 100) : 0;
    document.getElementById(id).textContent = `${hits} of ${subset.length} winters (${pct}%)`;
  });

  presetButtons.forEach((btn) => {
    const btnTemp = parseFloat(btn.dataset.temp);
    btn.classList.toggle("active", Math.abs(btnTemp - threshold) < 0.05);
  });
}

async function loadStation(code) {
  try {
    const [annualData, dailyData] = await Promise.all([
      d3.json(STATIONS[code].annual),
      d3.json(STATIONS[code].daily),
    ]);

    // Viz 1 — the timeline owns the shared threshold. Whenever it changes (drag, preset button, or a
    // drag on the snowpack chart routed through setThreshold), update the stats and mirror the new value
    // onto the snowpack chart. The snowpack update is silent so it doesn't bounce back here.
    activeTimeline = initTimeline("#viz-timeline", annualData.winters, {
      stationCode: code,
      initialThreshold: currentThreshold,
      onThresholdChange: (newTemp) => {
        updateStats(annualData.winters, newTemp);
        if (activeSnowpack) activeSnowpack.setThreshold(newTemp, true);
        if (activeDistribution) activeDistribution.setThreshold(newTemp);
      },
    });
    updateStats(annualData.winters, currentThreshold);

    // Viz 2
    activeDistribution = initDistribution("#viz-distribution", dailyData.days, {
      decadeA: Number(decadeASelect.value),
      decadeB: Number(decadeBSelect.value),
      initialThreshold: currentThreshold,
      onStatsUpdate: ({ deltaP50, deltaP01 }) => {
        document.getElementById("stat-p50-shift").textContent = formatDelta(deltaP50);
        document.getElementById("stat-p01-shift").textContent = formatDelta(deltaP01);
      },
    });

    // Viz 3 — starts at the current shared threshold (so switching stations doesn't reset it), and
    // dragging its line moves the timeline's line, which updates everything else.
    activeSnowpack = initSnowpack("#viz-snowpack", dailyData.days, {
      initialDepthCm: Number(snowDepthSelect.value),
      initialDecade: snowDecadeSelect.value,
      initialThreshold: currentThreshold,
      onThresholdChange: (newTemp) => {
        if (activeTimeline) activeTimeline.setThreshold(newTemp);
      },
      onStatsUpdate: ({ threshold, snowDays, bareDays, extremeSnow, extremeTotal, pctOnSnow }) => {
        const fmtCount = d3.format(",");
        document.getElementById("stat-extreme-snow-label").textContent =
          `Nights at or below ${formatTemp(threshold)} that had snow on the ground`;
        document.getElementById("stat-snow-days").textContent = `${fmtCount(snowDays)} nights`;
        document.getElementById("stat-bare-days").textContent = `${fmtCount(bareDays)} nights`;
        document.getElementById("stat-extreme-snow").textContent = extremeTotal
          ? `${fmtCount(extremeSnow)} of ${fmtCount(extremeTotal)} (${pctOnSnow}%)`
          : "No nights this cold";
      },
    });
  } catch (err) {
    console.error(`Failed to load data for ${code}:`, err);
  }
}

stationSelect.addEventListener("change", (e) => loadStation(e.target.value));

presetButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (activeTimeline) activeTimeline.setThreshold(parseFloat(btn.dataset.temp));
  });
});

function refreshDistribution() {
  if (activeDistribution) {
    activeDistribution.update(Number(decadeASelect.value), Number(decadeBSelect.value));
  }
}
decadeASelect.addEventListener("change", refreshDistribution);
decadeBSelect.addEventListener("change", refreshDistribution);

function refreshSnowpack() {
  if (activeSnowpack) {
    activeSnowpack.update(Number(snowDepthSelect.value), snowDecadeSelect.value);
  }
}
snowDepthSelect.addEventListener("change", refreshSnowpack);
snowDecadeSelect.addEventListener("change", refreshSnowpack);

loadStation("BWI");
