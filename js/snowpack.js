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

export function initSnowpack(containerSelector, days, options = {}) {
    const {
        initialDepthCm = 5,
        initialDecade = "all",
        initialThreshold = -15.0,
        onThresholdChange = () => { },
        onStatsUpdate = () => { },
    } = options;

    const width = 880;
    const height = 370;
    const margin = { top: 34, right: 32, bottom: 48, left: 56 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const midY = innerHeight / 2;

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
    const yUp = d3.scaleLinear().domain([0, 0.14]).range([midY, 0]);
    const yDown = d3.scaleLinear().domain([0, 0.14]).range([midY, innerHeight]);
    const grid = d3.range(-24, 16.5, 0.5);

    // Center baseline separating Snow (top) and Bare Ground (bottom)
    g.append("line")
        .attr("x1", 0)
        .attr("x2", innerWidth)
        .attr("y1", midY)
        .attr("y2", midY)
        .attr("stroke", "#94a3b8")
        .attr("stroke-width", 1);

    // Bottom x-axis
    g.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(d3.axisBottom(xScale).tickFormat((d) => `${d}°C`));

    g.append("text")
        .attr("x", innerWidth / 2)
        .attr("y", innerHeight + 38)
        .attr("text-anchor", "middle")
        .attr("fill", "#64748b")
        .attr("font-size", 12)
        .text("Daily Winter Minimum Temperature (°C)");

    // Half-panel labels
    g.append("text")
        .attr("x", innerWidth - 4)
        .attr("y", 16)
        .attr("text-anchor", "end")
        .attr("fill", "#0284c7")
        .attr("font-size", 12)
        .attr("font-weight", 700)
        .text("▲ Snow on Ground");

    g.append("text")
        .attr("x", innerWidth - 4)
        .attr("y", innerHeight - 8)
        .attr("text-anchor", "end")
        .attr("fill", "#64748b")
        .attr("font-size", 12)
        .attr("font-weight", 700)
        .text("▼ Bare Ground (0 cm)");

    const snowArea = d3
        .area()
        .curve(d3.curveBasis)
        .x((d) => xScale(d[0]))
        .y0(midY)
        .y1((d) => yUp(d[1]));

    const bareArea = d3
        .area()
        .curve(d3.curveBasis)
        .x((d) => xScale(d[0]))
        .y0(midY)
        .y1((d) => yDown(d[1]));

    const snowPath = g.append("path").attr("class", "snow-area");
    const barePath = g.append("path").attr("class", "bare-area");

    // Draggable vertical threshold line group
    const thresholdGroup = g.append("g").attr("class", "threshold-group-x");

    thresholdGroup
        .append("line")
        .attr("class", "threshold-hitarea")
        .attr("y1", 0)
        .attr("y2", innerHeight);

    thresholdGroup
        .append("line")
        .attr("class", "threshold-line")
        .attr("y1", 0)
        .attr("y2", innerHeight);

    thresholdGroup
        .append("rect")
        .attr("class", "threshold-badge")
        .attr("x", -40)
        .attr("y", -26)
        .attr("width", 80)
        .attr("height", 22)
        .attr("rx", 4);

    const thresholdLabel = thresholdGroup
        .append("text")
        .attr("class", "threshold-label")
        .attr("x", 0)
        .attr("y", -11)
        .attr("text-anchor", "middle");

    // Only include days with valid (non-null) snow depth
    const validDays = days.filter((d) => d[2] !== null && d[2] !== undefined);

    let currentDepthCm = initialDepthCm;
    let currentDecade = initialDecade;
    let currentThreshold = initialThreshold;
    let snowVals = [];
    let bareVals = [];

    function emitStats() {
        const extremeSnow = snowVals.filter((t) => t <= currentThreshold).length;
        const extremeBare = bareVals.filter((t) => t <= currentThreshold).length;
        const extremeTotal = extremeSnow + extremeBare;
        const pctOnSnow = extremeTotal ? Math.round((extremeSnow / extremeTotal) * 100) : 0;

        onStatsUpdate({
            depthCm: currentDepthCm,
            decadeFilter: currentDecade,
            threshold: currentThreshold,
            snowDays: snowVals.length,
            bareDays: bareVals.length,
            extremeSnow,
            extremeTotal,
            pctOnSnow,
        });
    }

    function setThreshold(tempC, silent = false) {
        // Clamp to [-24, 0] to stay aligned with Viz 1's cold-threshold range
        currentThreshold = Math.max(-24, Math.min(0, Math.round(tempC * 10) / 10));
        const xPos = xScale(currentThreshold);

        thresholdGroup.attr("transform", `translate(${xPos},0)`);
        thresholdLabel.text(`↔ ${currentThreshold.toFixed(1).replace("-", "−")} °C`);

        emitStats();
        if (!silent) onThresholdChange(currentThreshold);
    }

    function update(depthCm, decadeFilter) {
        currentDepthCm = depthCm;
        currentDecade = decadeFilter;

        const filtered =
            decadeFilter === "all"
                ? validDays
                : validDays.filter((d) => Math.floor(d[0] / 10) * 10 === Number(decadeFilter));

        snowVals = filtered.filter((d) => d[2] >= depthCm).map((d) => d[1]);
        bareVals = filtered.filter((d) => d[2] === 0).map((d) => d[1]);

        const snowKde = gaussianKDE(snowVals, grid);
        const bareKde = gaussianKDE(bareVals, grid);

        snowPath.datum(snowKde).transition().duration(250).attr("d", snowArea);
        barePath.datum(bareKde).transition().duration(250).attr("d", bareArea);

        emitStats();
    }

    const dragBehavior = d3.drag().on("drag", (event) => {
        const clampedX = Math.max(xScale(-24), Math.min(xScale(0), event.x));
        const newTemp = xScale.invert(clampedX);
        setThreshold(newTemp);
    });

    thresholdGroup.call(dragBehavior);
    update(initialDepthCm, initialDecade);
    setThreshold(initialThreshold, true);

    return { update, setThreshold };
}