import "../style/visual.less";
import {
  Application,
  Graphics,
  Container,
  Text,
  TextStyle,
  FederatedPointerEvent,
  Texture,
  Sprite,
} from "pixi.js";

export default class Visual extends WynVisual {
  private app: Application;
  private container: HTMLDivElement;
  private graphics: Graphics; // Layer for Wafer Map
  private overlayGraphics: Graphics; // Layer for Grid & Outline
  private textContainer: Container; // Layer for Axis Labels
  private isInitialized: boolean = false;
  private lastOptions: VisualNS.IVisualUpdateOptions;
  protected host: VisualNS.VisualHost; // Explicitly define host

  constructor(
    dom: HTMLDivElement,
    host: VisualNS.VisualHost,
    options: VisualNS.IVisualUpdateOptions
  ) {
    super(dom, host, options);
    this.host = host; // Assign host
    this.container = dom;
    this.container.style.overflow = "hidden"; // Prevent scrollbars
    this.app = new Application();
    this.initPixi();
  }

  private async initPixi() {
    await this.app.init({
      backgroundAlpha: 0,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
      width: this.container.clientWidth,
      height: this.container.clientHeight,
    });
    this.app.canvas.style.display = "block";
    this.app.canvas.style.width = "100%";
    this.app.canvas.style.height = "100%";
    this.container.appendChild(this.app.canvas);

    // Create layers
    this.overlayGraphics = new Graphics();
    this.graphics = new Graphics();
    this.textContainer = new Container();

    this.app.stage.addChild(this.overlayGraphics); // Bottom layer (Outline, Grid)
    this.app.stage.addChild(this.graphics); // Middle layer (Dies)
    this.app.stage.addChild(this.textContainer); // Top layer (Text)

    this.isInitialized = true;

    // Tooltip interaction
    this.app.stage.eventMode = "static";
    this.app.stage.hitArea = this.app.screen;
    this.app.stage.on("pointermove", this.onPointerMove.bind(this));
    this.app.stage.on("pointerout", () => {
      this.host.toolTipService.hide();
    });

    if (this.lastOptions) {
      this.update(this.lastOptions);
    }
  }

  // Store data for interactivity
  private currentData: any = null;
  private transformState: any = null;
  private tooltipTimeout: any = null;
  private lastTooltipKey: string | null = null;

  private onPointerMove(e: FederatedPointerEvent) {
    if (!this.currentData || !this.transformState) return;

    const { global } = e;
    const { offsetX, offsetY, scale, minX, minY, dieSize } =
      this.transformState;

    // Inverse transform: Screen -> Data
    // ScreenX = OffsetX + (DataX - MinX) * Scale + DieOffset
    // DataX = (ScreenX - OffsetX - DieOffset) / Scale + MinX

    const dieOffset = (scale - dieSize) / 2;
    const rawX = (global.x - offsetX - dieOffset) / scale + minX;
    const rawY = (global.y - offsetY - dieOffset) / scale + minY;

    const x = Math.round(rawX);
    const y = Math.round(rawY);

    // Check if valid integer coordinate and within bounds
    // A more precise check would be to see if the point is actually inside the Die rect
    // But for performance, simple rounding is okay, then check lookup.

    // For Texture based rendering, interaction still uses the same logic
    // because transformState contains the grid logic.

    const key = `${x},${y}`;

    // Optimization: If hovering over the same die, do nothing
    if (key === this.lastTooltipKey) return;

    this.lastTooltipKey = key;

    // Debounce tooltip updates to prevent flickering when moving fast
    if (this.tooltipTimeout) {
      clearTimeout(this.tooltipTimeout);
    }

    this.tooltipTimeout = setTimeout(() => {
      let val: number | undefined;

      if (this.currentData.useDenseArray) {
        const { minX, minY, gridWidth } = this.currentData;
        // Check bounds
        if (x >= minX && y >= minY) {
          const index = (y - minY) * gridWidth + (x - minX);
          // Check array bounds
          if (index >= 0 && index < this.currentData.lookup.length) {
            val = this.currentData.lookup[index];
          }
        }
      } else {
        val = this.currentData.lookup.get(key);
      }

      if (val !== undefined && !isNaN(val)) {
        // Show Tooltip
        this.host.toolTipService.show({
          position: { x: global.x, y: global.y },
          title: `Die (${x}, ${y})`,
          fields: [
            {
              label: "Value",
              value: val.toString(),
            },
          ],
          selected: [],
        });
      } else {
        this.host.toolTipService.hide();
      }
    }, 5); // 60ms delay to stabilize
  }

  public update(options: VisualNS.IVisualUpdateOptions) {
    console.log("Visual update called", options);
    this.lastOptions = options;
    if (!this.isInitialized) {
      console.log("Visual not initialized");
      return;
    }

    // Handle Resize manually
    if (options.viewport) {
      const { width, height } = options.viewport;
      if (width > 0 && height > 0) {
        this.app.renderer.resize(width, height);
      }
    }

    const dataViews = options.dataViews;
    if (!dataViews || dataViews.length === 0 || !dataViews[0].plain) {
      console.log("No data views, rendering mock data...");
      // Fallback for completely empty dataViews (initial load)
      this.renderMockData(options);
      return;
    }

    const plain = dataViews[0].plain;
    const profile = plain.profile;

    const xKey = this.findDataKey(profile, "die_x");
    const yKey = this.findDataKey(profile, "die_y");
    const valueKey = this.findDataKey(profile, "value");

    if (!xKey || !yKey || !valueKey) {
      console.log("Missing data keys, rendering mock data...");
      this.renderMockData(options);
      return;
    }

    console.log("Data bound:", { xKey, yKey, valueKey });
    const data = plain.data;
    const properties = options.properties || {};

    // Options
    const config = {
      dieShape: properties["dieShape"] || "circle",
      dieFillRatio: properties["dieSize"] || 0.85,
      backgroundColor: properties["backgroundColor"] || "#101020",
      showGrid: properties["showGrid"] !== false, // default true
      gridColor: properties["gridColor"] || "#303040",
      showOutline: properties["showOutline"] !== false, // default true
      outlineColor: properties["outlineColor"] || "#404050",
      colorLow: properties["colorLow"] || "#00FF99",
      colorMid: properties["colorMid"] || "#FFFF00",
      colorHigh: properties["colorHigh"] || "#FF3366",
    };

    this.app.renderer.background.color = config.backgroundColor;

    this.renderWaferMap(data, xKey, yKey, valueKey, config, false);
  }

  private renderMockData(options: VisualNS.IVisualUpdateOptions) {
    const mockData = this.generateMockData();
    const properties = options.properties || {};
    const config = {
      dieShape: properties["dieShape"] || "circle",
      dieFillRatio: properties["dieSize"] || 0.85,
      backgroundColor: properties["backgroundColor"] || "#101020",
      showGrid: properties["showGrid"] !== false,
      gridColor: properties["gridColor"] || "#303040",
      showOutline: properties["showOutline"] !== false,
      outlineColor: properties["outlineColor"] || "#404050",
      colorLow: properties["colorLow"] || "#00FF99",
      colorMid: properties["colorMid"] || "#FFFF00",
      colorHigh: properties["colorHigh"] || "#FF3366",
    };

    this.app.renderer.background.color = config.backgroundColor;
    this.renderWaferMap(mockData, null, null, null, config, true);
  }

  private generateMockData(): any[] {
    const data = [];
    const radius = 20;
    const center = 20;

    for (let x = 0; x <= 40; x++) {
      for (let y = 0; y <= 40; y++) {
        const dx = x - center;
        const dy = y - center;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist <= radius) {
          let v = 0.05; // Base good

          // Pattern: Edge Ring
          if (dist > radius * 0.9) v = 0.8;

          // Pattern: Center Spot
          if (dist < 5) v = 0.4;

          // Pattern: Scratch
          if (Math.abs(dx - dy) < 2 && dx > 0) v = 0.9;

          data.push({
            x: x,
            y: y,
            v: Math.min(1, Math.max(0, v + Math.random() * 0.1)),
          });
        }
      }
    }
    return data;
  }

  private findDataKey(profile: any, role: string): string | null {
    if (
      profile &&
      profile[role] &&
      profile[role].values &&
      profile[role].values.length > 0
    ) {
      return profile[role].values[0].display as string;
    }
    return null;
  }

  private renderWaferMap(
    data: any[],
    xKey: string | null,
    yKey: string | null,
    valueKey: string | null,
    config: any,
    isMock: boolean
  ) {
    const { width, height } = this.app.screen;
    this.graphics.clear();
    this.overlayGraphics.clear();
    this.textContainer.removeChildren();

    if (data.length === 0) return;

    // 1. Calculate Bounds
    let minX = Number.MAX_VALUE;
    let maxX = Number.MIN_VALUE;
    let minY = Number.MAX_VALUE;
    let maxY = Number.MIN_VALUE;
    let minVal = Number.MAX_VALUE;
    let maxVal = Number.MIN_VALUE;

    // Pre-scan to determine range
    for (const row of data) {
      const x = isMock ? row.x : Number(row[xKey]);
      const y = isMock ? row.y : Number(row[yKey]);
      const v = isMock ? row.v : Number(row[valueKey]);

      if (!isNaN(x) && !isNaN(y)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        if (!isNaN(v)) {
          if (v < minVal) minVal = v;
          if (v > maxVal) maxVal = v;
        }
      }
    }

    if (minX === Number.MAX_VALUE) return;

    const xSpan = maxX - minX;
    const ySpan = maxY - minY;
    const gridWidth = Math.max(xSpan, 1);
    const gridHeight = Math.max(ySpan, 1);

    // 2. Build Lookup
    const totalPoints = (gridWidth + 1) * (gridHeight + 1);
    const useDenseArray = totalPoints < 5000 * 5000;

    let lookup: any;

    if (useDenseArray) {
      lookup = new Float32Array(totalPoints).fill(NaN);

      for (const row of data) {
        const x = isMock ? row.x : Number(row[xKey]);
        const y = isMock ? row.y : Number(row[yKey]);
        const v = isMock ? row.v : Number(row[valueKey]);

        if (!isNaN(x) && !isNaN(y)) {
          const index = (y - minY) * (gridWidth + 1) + (x - minX);
          lookup[index] = v;
        }
      }
    } else {
      lookup = new Map<string, number>();
      for (const row of data) {
        const x = isMock ? row.x : Number(row[xKey]);
        const y = isMock ? row.y : Number(row[yKey]);
        const v = isMock ? row.v : Number(row[valueKey]);
        if (!isNaN(x) && !isNaN(y)) {
          lookup.set(`${x},${y}`, v);
        }
      }
    }

    this.currentData = {
      lookup,
      useDenseArray,
      minX,
      minY,
      gridWidth: gridWidth + 1,
    };

    // 3. Coordinate System
    const paddingLeft = 45;
    const paddingBottom = 45;
    const paddingTop = 25;
    const paddingRight = 25;

    const availWidth = width - paddingLeft - paddingRight;
    const availHeight = height - paddingTop - paddingBottom;

    if (availWidth <= 0 || availHeight <= 0) return;

    const logicalWidth = gridWidth + 1;
    const logicalHeight = gridHeight + 1;

    const scaleX = availWidth / logicalWidth;
    const scaleY = availHeight / logicalHeight;
    const scale = Math.min(scaleX, scaleY);

    const drawnWidth = logicalWidth * scale;
    const drawnHeight = logicalHeight * scale;

    const offsetX = paddingLeft + (availWidth - drawnWidth) / 2;
    const offsetY = paddingTop + (availHeight - drawnHeight) / 2;

    const dieSize = scale * Math.min(Math.max(config.dieFillRatio, 0.1), 1.0);
    const dieOffset = (scale - dieSize) / 2;

    // Save transform state
    this.transformState = { offsetX, offsetY, scale, minX, minY, dieSize };

    // 4. Render Outline
    if (config.showOutline) {
      const centerX = (maxX + minX) / 2;
      const centerY = (maxY + minY) / 2;
      const radiusData = Math.max(xSpan, ySpan) / 2 + 1;

      const cx = offsetX + (centerX - minX) * scale + scale / 2;
      const cy = offsetY + (centerY - minY) * scale + scale / 2;
      const r = radiusData * scale;

      this.overlayGraphics.circle(cx, cy, r);
      this.overlayGraphics.fill(config.outlineColor);
      this.overlayGraphics.stroke({ width: 2, color: 0x999999 });
    }

    // 5. Render Grid
    if (config.showGrid) {
      const gridColor = this.hexToRgb(config.gridColor);
      const gridHex = (gridColor[0] << 16) + (gridColor[1] << 8) + gridColor[2];

      const stepX = Math.ceil(logicalWidth / 10);
      const stepY = Math.ceil(logicalHeight / 10);

      const textStyle = new TextStyle({
        fontSize: 10,
        fill: "#666666",
        fontFamily: "Arial",
      });

      for (let x = minX; x <= maxX + 1; x += stepX) {
        const px = offsetX + (x - minX) * scale;
        this.overlayGraphics.moveTo(px, offsetY);
        this.overlayGraphics.lineTo(px, offsetY + drawnHeight);
        this.overlayGraphics.stroke({ width: 1, color: gridHex, alpha: 0.5 });

        if (x <= maxX) {
          const label = new Text({ text: x.toString(), style: textStyle });
          label.x = px + scale / 2;
          label.y = offsetY + drawnHeight + 5;
          label.anchor.set(0.5, 0);
          this.textContainer.addChild(label);
        }
      }

      for (let y = minY; y <= maxY + 1; y += stepY) {
        const py = offsetY + (y - minY) * scale;
        this.overlayGraphics.moveTo(offsetX, py);
        this.overlayGraphics.lineTo(offsetX + drawnWidth, py);
        this.overlayGraphics.stroke({ width: 1, color: gridHex, alpha: 0.5 });

        if (y <= maxY) {
          const label = new Text({ text: y.toString(), style: textStyle });
          label.x = offsetX - 5;
          label.y = py + scale / 2;
          label.anchor.set(1, 0.5);
          this.textContainer.addChild(label);
        }
      }
    }

    // 6. Render Dies
    const MAX_TEXTURE_SIZE = 4096;
    const pixelsPerDie = Math.floor(
      Math.min(
        MAX_TEXTURE_SIZE / logicalWidth,
        MAX_TEXTURE_SIZE / logicalHeight
      )
    );

    if (pixelsPerDie >= 1) {
      const canvas = document.createElement("canvas");
      canvas.width = logicalWidth * pixelsPerDie;
      canvas.height = logicalHeight * pixelsPerDie;
      const ctx = canvas.getContext("2d");

      if (!ctx) return;

      const cLow = this.hexToRgb(config.colorLow);
      const cMid = this.hexToRgb(config.colorMid);
      const cHigh = this.hexToRgb(config.colorHigh);
      const valRange = maxVal - minVal || 1;

      const canvasDieSize =
        pixelsPerDie * Math.min(Math.max(config.dieFillRatio, 0.1), 1.0);
      const canvasDieOffset = (pixelsPerDie - canvasDieSize) / 2;
      const radius = canvasDieSize / 2;

      for (const row of data) {
        const x = isMock ? row.x : Number(row[xKey]);
        const y = isMock ? row.y : Number(row[yKey]);
        const v = isMock ? row.v : Number(row[valueKey]);

        if (isNaN(x) || isNaN(y)) continue;

        const t = (v - minVal) / valRange;
        const colorInt = this.interpolateColor3(cLow, cMid, cHigh, t);
        const colorHex = "#" + ("000000" + colorInt.toString(16)).slice(-6);
        ctx.fillStyle = colorHex;

        const px = (x - minX) * pixelsPerDie + canvasDieOffset;
        const py = (y - minY) * pixelsPerDie + canvasDieOffset;

        if (config.dieShape === "circle") {
          ctx.beginPath();
          ctx.arc(px + radius, py + radius, radius, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(px, py, canvasDieSize, canvasDieSize);
        }
      }

      const texture = Texture.from(canvas);
      const sprite = new Sprite(texture);
      const spriteScale = scale / pixelsPerDie;
      sprite.scale.set(spriteScale);
      sprite.x = offsetX;
      sprite.y = offsetY;

      this.graphics.removeChildren();
      this.graphics.addChild(sprite);
    } else {
      this.graphics.removeChildren();

      const cLow = this.hexToRgb(config.colorLow);
      const cMid = this.hexToRgb(config.colorMid);
      const cHigh = this.hexToRgb(config.colorHigh);
      const valRange = maxVal - minVal || 1;
      const radius = dieSize / 2;

      for (const row of data) {
        const x = isMock ? row.x : Number(row[xKey]);
        const y = isMock ? row.y : Number(row[yKey]);
        const v = isMock ? row.v : Number(row[valueKey]);

        if (isNaN(x) || isNaN(y)) continue;

        const px = offsetX + (x - minX) * scale + dieOffset;
        const py = offsetY + (y - minY) * scale + dieOffset;

        const t = (v - minVal) / valRange;
        const color = this.interpolateColor3(cLow, cMid, cHigh, t);

        if (config.dieShape === "circle") {
          this.graphics.circle(px + radius, py + radius, radius);
        } else {
          this.graphics.rect(px, py, dieSize, dieSize);
        }
        this.graphics.fill({ color: color });
      }
    }
  }

  private hexToRgb(hex: string): [number, number, number] {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result
      ? [
          parseInt(result[1], 16),
          parseInt(result[2], 16),
          parseInt(result[3], 16),
        ]
      : [0, 0, 0];
  }

  private interpolateColor3(
    c1: [number, number, number],
    c2: [number, number, number],
    c3: [number, number, number],
    t: number
  ): number {
    if (t < 0.5) {
      return this.interpolateColor(c1, c2, t * 2);
    } else {
      return this.interpolateColor(c2, c3, (t - 0.5) * 2);
    }
  }

  private interpolateColor(
    c1: [number, number, number],
    c2: [number, number, number],
    t: number
  ): number {
    const r = Math.round(c1[0] + (c2[0] - c1[0]) * t);
    const g = Math.round(c1[1] + (c2[1] - c1[1]) * t);
    const b = Math.round(c1[2] + (c2[2] - c1[2]) * t);
    return (r << 16) + (g << 8) + b;
  }

  public onDestroy(): void {
    if (this.app) {
      this.app.destroy(true, { children: true, texture: true });
    }
  }

  public getInspectorHiddenState(
    options: VisualNS.IVisualUpdateOptions
  ): string[] {
    return null;
  }

  public getActionBarHiddenState(
    options: VisualNS.IVisualUpdateOptions
  ): string[] {
    return null;
  }

  public getColorAssignmentConfigMapping(
    dataViews: VisualNS.IDataView[]
  ): VisualNS.IColorAssignmentConfigMapping {
    return null;
  }
}
