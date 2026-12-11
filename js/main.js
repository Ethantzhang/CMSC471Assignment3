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
  { id: "stat-era-3", start: 2006, end: 2026 },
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
    document.getElementById(id).textContent = `${hits} / ${subset.length} (${pct}%)`;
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

    // Viz 1
    activeTimeline = initTimeline("#viz-timeline", annualData.winters, {
      stationCode: code,
      initialThreshold: currentThreshold,
      onThresholdChange: (newTemp) => updateStats(annualData.winters, newTemp),
    });
    updateStats(annualData.winters, currentThreshold);

    // Viz 2
    activeDistribution = initDistribution("#viz-distribution", dailyData.days, {
      decadeA: Number(decadeASelect.value),
      decadeB: Number(decadeBSelect.value),
      onStatsUpdate: ({ deltaP50, deltaP01 }) => {
        document.getElementById("stat-p50-shift").textContent = formatDelta(deltaP50);
        document.getElementById("stat-p01-shift").textContent = formatDelta(deltaP01);
      },
    });

    // Viz 3
    activeSnowpack = initSnowpack("#viz-snowpack", dailyData.days, {
      initialDepthCm: Number(snowDepthSelect.value),
      initialDecade: snowDecadeSelect.value,
      onStatsUpdate: ({ snowDays, bareDays, extremeSnow, extremeTotal, pctOnSnow }) => {
        document.getElementById("stat-snow-days").textContent = `${snowDays} days`;
        document.getElementById("stat-bare-days").textContent = `${bareDays} days`;
        document.getElementById("stat-extreme-snow").textContent = extremeTotal
          ? `${extremeSnow} / ${extremeTotal} (${pctOnSnow}%)`
          : "0 nights";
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
