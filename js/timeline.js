export function initTimeline(containerSelector, winters, options = {}) {
    const {
        stationCode = "BWI",
        initialThreshold = -15.0,
        yDomain = [-25, 0],
        onThresholdChange = () => { },
    } = options;

    const width = 880;
    const height = 400;
    const margin = { top: 24, right: 92, bottom: 44, left: 56 };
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

    // Scales
    const xExtent = d3.extent(winters, (d) => d.winter_year);
    const xScale = d3
        .scaleLinear()
        .domain([xExtent[0] - 1, xExtent[1] + 1])
        .range([0, innerWidth]);

    const [yMin, yMax] = yDomain;
    const yScale = d3.scaleLinear().domain([yMin, yMax]).range([innerHeight, 0]);

    // Horizontal gridlines
    g.append("g")
        .attr("class", "grid")
        .call(d3.axisLeft(yScale).ticks(5).tickSize(-innerWidth).tickFormat(""));

    // Axes
    g.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(d3.axisBottom(xScale).tickFormat(d3.format("d")));

    g.append("g")
        .attr("class", "axis")
        .call(d3.axisLeft(yScale).ticks(5).tickFormat((d) => `${d}°C`));

    // Axis labels
    g.append("text")
        .attr("x", innerWidth / 2)
        .attr("y", innerHeight + 36)
        .attr("text-anchor", "middle")
        .attr("fill", "#64748b")
        .attr("font-size", 12)
        .text("Winter Season (Year Ending)");

    g.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -innerHeight / 2)
        .attr("y", -42)
        .attr("text-anchor", "middle")
        .attr("fill", "#64748b")
        .attr("font-size", 12)
        .text("Annual Minimum Temperature (°C)");

    // Shared tooltip
    const tooltip = d3.select("#tooltip");

    // Simple linear regression trend line
    const meanX = d3.mean(winters, (d) => d.winter_year);
    const meanY = d3.mean(winters, (d) => d.min_tmin);
    const slope =
        d3.sum(winters, (d) => (d.winter_year - meanX) * (d.min_tmin - meanY)) /
        d3.sum(winters, (d) => (d.winter_year - meanX) ** 2);
    const intercept = meanY - slope * meanX;

    const x1 = xScale(xExtent[0]);
    const y1 = yScale(slope * xExtent[0] + intercept);
    const x2 = xScale(xExtent[1]);
    const y2 = yScale(slope * xExtent[1] + intercept);

    const slopePerDecade = slope * 10;
    const rateSign = slopePerDecade >= 0 ? "+" : "−";
    const formattedRate = `${rateSign}${Math.abs(slopePerDecade).toFixed(2)} °C / decade`;

    const trendLine = g
        .append("line")
        .attr("class", "trend-line")
        .attr("x1", x1)
        .attr("y1", y1)
        .attr("x2", x2)
        .attr("y2", y2);

    // Invisible wider hit area for easy hovering over the trend line
    g.append("line")
        .attr("class", "trend-hitarea")
        .attr("x1", x1)
        .attr("y1", y1)
        .attr("x2", x2)
        .attr("y2", y2)
        .on("mouseenter", () => {
            trendLine.style("opacity", 1).style("stroke-width", 2.75);
            tooltip
                .style("opacity", 1)
                .html(
                    `<strong>${stationCode} Linear Trend (${xExtent[0]}–${xExtent[1]})</strong><br/>
           Change: <strong>${formattedRate}</strong>`
                );
        })
        .on("mousemove", (event) => {
            tooltip
                .style("left", `${event.pageX + 14}px`)
                .style("top", `${event.pageY - 28}px`);
        })
        .on("mouseleave", () => {
            trendLine.style("opacity", 0.55).style("stroke-width", 1.75);
            tooltip.style("opacity", 0);
        });

    // Lollipop stems (from 0 °C down to min_tmin)
    const stems = g
        .selectAll(".stem")
        .data(winters)
        .join("line")
        .attr("class", "stem")
        .attr("x1", (d) => xScale(d.winter_year))
        .attr("x2", (d) => xScale(d.winter_year))
        .attr("y1", yScale(0))
        .attr("y2", (d) => yScale(d.min_tmin))
        .attr("stroke-width", 1.5);

    // Data dots (drawn above trend hit area so dot hover takes priority)
    const dots = g
        .selectAll(".dot")
        .data(winters)
        .join("circle")
        .attr("class", "dot")
        .attr("cx", (d) => xScale(d.winter_year))
        .attr("cy", (d) => yScale(d.min_tmin))
        .attr("r", 5)
        .attr("stroke", "#ffffff")
        .attr("stroke-width", 1.2)
        .on("mouseenter", function (event, d) {
            d3.select(this).transition().duration(100).attr("r", 7.5);
            const snowText =
                d.snow_depth_on_min_cm !== null && d.snow_depth_on_min_cm !== undefined
                    ? `${d.snow_depth_on_min_cm} cm`
                    : "Unavailable (flagged)";
            tooltip
                .style("opacity", 1)
                .html(
                    `<strong>Winter ${d.winter_year - 1}–${String(d.winter_year).slice(-2)}</strong><br/>
           Coldest night: <strong>${d.min_tmin.toFixed(1).replace("-", "−")} °C</strong><br/>
           Date: ${d.min_date ?? "N/A"}<br/>
           Snow depth: ${snowText}`
                );
        })
        .on("mousemove", (event) => {
            tooltip
                .style("left", `${event.pageX + 14}px`)
                .style("top", `${event.pageY - 28}px`);
        })
        .on("mouseleave", function () {
            d3.select(this).transition().duration(100).attr("r", 5);
            tooltip.style("opacity", 0);
        });

    // Draggable threshold line group
    const thresholdGroup = g.append("g").attr("class", "threshold-group");

    thresholdGroup
        .append("line")
        .attr("class", "threshold-hitarea")
        .attr("x1", 0)
        .attr("x2", innerWidth);

    thresholdGroup
        .append("line")
        .attr("class", "threshold-line")
        .attr("x1", 0)
        .attr("x2", innerWidth);

    thresholdGroup
        .append("rect")
        .attr("class", "threshold-badge")
        .attr("x", innerWidth + 6)
        .attr("y", -11)
        .attr("width", 78)
        .attr("height", 22)
        .attr("rx", 4);

    const thresholdLabel = thresholdGroup
        .append("text")
        .attr("class", "threshold-label")
        .attr("x", innerWidth + 45)
        .attr("y", 4)
        .attr("text-anchor", "middle");

    let currentThreshold = initialThreshold;

    function renderThreshold(tempC, silent = false) {
        // Lowest allowed threshold is -24 °C to match the snowpack chart, whose x-axis starts at -24 °C.
        currentThreshold = Math.max(-24, Math.min(yMax, Math.round(tempC * 10) / 10));
        const yPos = yScale(currentThreshold);

        thresholdGroup.attr("transform", `translate(0,${yPos})`);
        thresholdLabel.text(`↕ ${currentThreshold.toFixed(1).replace("-", "−")} °C`);

        stems.attr("stroke", (d) =>
            d.min_tmin <= currentThreshold ? "#93c5fd" : "#e2e8f0"
        );

        dots.attr("fill", (d) =>
            d.min_tmin <= currentThreshold ? "#1d4ed8" : "#cbd5e1"
        );

        if (!silent) onThresholdChange(currentThreshold);
    }


    const dragBehavior = d3.drag().on("drag", (event) => {
        const clampedY = Math.max(0, Math.min(innerHeight, event.y));
        const newTemp = yScale.invert(clampedY);
        renderThreshold(newTemp);
    });

    thresholdGroup.call(dragBehavior);
    renderThreshold(initialThreshold);

    return {
        setThreshold: renderThreshold,
    };
}