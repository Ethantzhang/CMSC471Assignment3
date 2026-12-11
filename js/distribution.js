function gaussianKDE(values, grid, bandwidth = 1.6) {
    const n = values.length;
    if (!n) return grid.map((x) => [x, 0]);
    const factor = 1 / (n * bandwidth * Math.sqrt(2 * Math.PI));
    return grid.map((x) => {
        let sum = 0;
        for (let i = 0; i < n; i++) {
            const z = (x - values[i]) / bandwidth;
            sum += Math.exp(-0.5 * z * z);
        }
        return [x, sum * factor];
    });
}

function formatDelta(val) {
    const sign = val >= 0 ? "+" : "−";
    return `${sign}${Math.abs(val).toFixed(1)} °C`;
}

export function initDistribution(containerSelector, days, options = {}) {
    const {
        decadeA = 1960,
        decadeB = 2020,
        initialThreshold = -15.0,
        onStatsUpdate = () => { },
    } = options;

    const width = 880;
    const height = 380;
    const margin = { top: 32, right: 32, bottom: 48, left: 56 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const container = d3.select(containerSelector);
    container.selectAll("*").remove();

    const svg = container
        .append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("preserveAspectRatio", "xMidYMid meet");

    const g = svg
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    const xScale = d3.scaleLinear().domain([-24, 16]).range([0, innerWidth]);
    const yScale = d3.scaleLinear().domain([0, 0.11]).range([innerHeight, 0]);
    const grid = d3.range(-24, 16.5, 0.5);

    // Gridlines & axes
    g.append("g")
        .attr("class", "grid")
        .call(d3.axisLeft(yScale).ticks(5).tickSize(-innerWidth).tickFormat(""));

    g.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(d3.axisBottom(xScale).tickFormat((d) => `${d}°C`));

    g.append("g")
        .attr("class", "axis")
        // Density is per 1 °C, so 0.08 means "8% of nights fall within each 1 °C band" around that temperature.
        .call(d3.axisLeft(yScale).ticks(5).tickFormat((d) => `${Math.round(d * 100)}%`));

    g.append("text")
        .attr("x", innerWidth / 2)
        .attr("y", innerHeight + 38)
        .attr("text-anchor", "middle")
        .attr("fill", "#64748b")
        .attr("font-size", 12)
        .text("Daily Winter Minimum Temperature (°C)");

    g.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -innerHeight / 2)
        .attr("y", -42)
        .attr("text-anchor", "middle")
        .attr("fill", "#64748b")
        .attr("font-size", 12)
        .text("Share of nights (per 1 °C)");

    // Group daily TMIN values by decade
    const byDecade = d3.group(days, (d) => Math.floor(d[0] / 10) * 10);

    const area = d3
        .area()
        .curve(d3.curveBasis)
        .x((d) => xScale(d[0]))
        .y0(innerHeight)
        .y1((d) => yScale(d[1]));

    const line = d3
        .line()
        .curve(d3.curveBasis)
        .x((d) => xScale(d[0]))
        .y((d) => yScale(d[1]));

    // Faint, non-draggable cold-threshold line, drawn first so the curves sit on top of it.
    // It follows the shared threshold set by the timeline / snowpack charts and the preset buttons.
    const thresholdLine = g
        .append("line")
        .attr("class", "threshold-line-subtle")
        .attr("y1", 0)
        .attr("y2", innerHeight);
    const thresholdText = g
        .append("text")
        .attr("class", "threshold-label-subtle")
        .attr("y", -6)
        .attr("text-anchor", "middle")
        .text("cold threshold");

    // Layers
    const areaA = g.append("path").attr("class", "kde-area-a");
    const lineA = g.append("path").attr("class", "kde-line-a");
    const areaB = g.append("path").attr("class", "kde-area-b");
    const lineB = g.append("path").attr("class", "kde-line-b");
    const markersLayer = g.append("g").attr("class", "percentile-markers");

    // Legend (top right, where both curves are near zero)
    const legend = g.append("g").attr("transform", `translate(${innerWidth - 170}, 6)`);
    const legendRows = ["a", "b"].map((k, i) => {
        const row = legend.append("g").attr("transform", `translate(0, ${i * 20})`);
        row.append("rect").attr("class", `kde-area-${k} legend-swatch-${k}`).attr("width", 14).attr("height", 10).attr("y", -9).attr("rx", 2);
        return row.append("text").attr("class", "legend-text").attr("x", 20);
    });

    // Partial decades are labeled so readers know they have fewer winters
    const decadeLabel = (dec) =>
        dec === 1950 ? "1950s (1956–59)" : dec === 2020 ? "2020s (2020–24)" : `${dec}s`;

    function render(decA, decB) {
        const valsA = (byDecade.get(decA) || []).map((d) => d[1]).sort(d3.ascending);
        const valsB = (byDecade.get(decB) || []).map((d) => d[1]).sort(d3.ascending);

        legendRows[0].text(`Baseline: ${decadeLabel(decA)}`);
        legendRows[1].text(`Comparison: ${decadeLabel(decB)}`);

        const kdeA = gaussianKDE(valsA, grid);
        const kdeB = gaussianKDE(valsB, grid);

        areaA.datum(kdeA).transition().duration(300).attr("d", area);
        lineA.datum(kdeA).transition().duration(300).attr("d", line);
        areaB.datum(kdeB).transition().duration(300).attr("d", area);
        lineB.datum(kdeB).transition().duration(300).attr("d", line);

        const p01A = d3.quantile(valsA, 0.01);
        const p50A = d3.quantile(valsA, 0.5);
        const p01B = d3.quantile(valsB, 0.01);
        const p50B = d3.quantile(valsB, 0.5);

        markersLayer.selectAll("*").remove();

        if (p01A != null && p01B != null) {
            drawShiftAnnotation(markersLayer, xScale, innerHeight, p01A, p01B, "1st pct", 14);
            drawShiftAnnotation(markersLayer, xScale, innerHeight, p50A, p50B, "Median", 48);

            onStatsUpdate({
                decA,
                decB,
                p01A,
                p01B,
                p50A,
                p50B,
                deltaP01: p01B - p01A,
                deltaP50: p50B - p50A,
            });
        }
    }

    function drawShiftAnnotation(layer, xScale, innerH, valA, valB, label, topOffset) {
        const xA = xScale(valA);
        const xB = xScale(valB);

        // Vertical reference pins
        layer
            .append("line")
            .attr("x1", xA)
            .attr("x2", xA)
            .attr("y1", topOffset)
            .attr("y2", innerH)
            .attr("stroke", "#7c3aed")
            .attr("stroke-dasharray", "4 3")
            .attr("stroke-width", 1.5);

        layer
            .append("line")
            .attr("x1", xB)
            .attr("x2", xB)
            .attr("y1", topOffset)
            .attr("y2", innerH)
            .attr("stroke", "#0d9488")
            .attr("stroke-dasharray", "4 3")
            .attr("stroke-width", 1.5);

        // Horizontal bridge showing the shift
        layer
            .append("line")
            .attr("x1", xA)
            .attr("x2", xB)
            .attr("y1", topOffset + 8)
            .attr("y2", topOffset + 8)
            .attr("stroke", "#0f172a")
            .attr("stroke-width", 2);

        const midX = (xA + xB) / 2;
        layer
            .append("text")
            .attr("x", midX)
            .attr("y", topOffset + 2)
            .attr("text-anchor", "middle")
            .attr("font-size", 11)
            .attr("font-weight", 700)
            .attr("fill", "#0f172a")
            .text(`${label}: ${formatDelta(valB - valA)}`);
    }

    function setThreshold(tempC) {
        const x = xScale(Math.max(-24, Math.min(0, tempC)));
        thresholdLine.attr("x1", x).attr("x2", x);
        thresholdText.attr("x", x);
    }

    render(decadeA, decadeB);
    setThreshold(initialThreshold);

    return { update: render, setThreshold };
}