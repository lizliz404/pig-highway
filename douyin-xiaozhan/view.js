import {
  CanvasTexture,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { pointerToCanvasUV } from './pointer-coordinates.js';
import { centeredBand, drawFittedText, isPointInteractive, placeCenteredHitbox, resolveSafeRegions, safeBox as computeSafeBox } from './safe-layout.js';

export const canvas = document.querySelector('canvas#main-canvas');

function viewportRect(width, height) {
  return { left: 0, top: 0, right: width, bottom: height };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function createView() {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const camera = new PerspectiveCamera(70, 9 / 16, 0.12, 260);
  camera.position.set(-1.32, 1.68, 4.15);
  camera.lookAt(-1.38, 0.86, -26);

  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = 540;
  hudCanvas.height = 960;
  const hud = hudCanvas.getContext('2d');
  const hudLayer = { ctx: hud, drawFittedText, drawRoundedRect };

  function createHudTexture() {
    const t = new CanvasTexture(hudCanvas);
    t.colorSpace = SRGBColorSpace;
    t.minFilter = LinearFilter;
    t.generateMipmaps = false;
    return t;
  }

  let texture = createHudTexture();
  const overlay = new Scene();
  const overlayCamera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 5);
  overlayCamera.position.z = 1;
  const overlayMesh = new Mesh(
    new PlaneGeometry(2, 2),
    new MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }),
  );
  overlay.add(overlayMesh);

  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let box = null;
  let lastRegions = null;
  let headerBand = null;
  let entryRect = null;
  let retryRect = null;
  let layoutRev = 0;
  let font = 'sans-serif';
  let lastHudKey = '';
  let lastHudDrawAt = 0;
  let contextLost = false;

  const onContextLost = (e) => {
    e?.preventDefault?.();
    contextLost = true;
  };
  const onContextRestored = () => {
    contextLost = false;
    texture.needsUpdate = true;
    render();
  };
  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);

  function syncHudSurfaceSize(targetW, targetH) {
    const nextW = Math.min(2048, Math.max(1, Math.round(targetW)));
    const nextH = Math.min(2048, Math.max(1, Math.round(targetH)));
    if (hudCanvas.width === nextW && hudCanvas.height === nextH) return;
    texture.dispose();
    hudCanvas.width = nextW;
    hudCanvas.height = nextH;
    texture = createHudTexture();
    overlayMesh.material.map = texture;
    overlayMesh.material.needsUpdate = true;
  }

  function layout(snapshot, sceneName = 'feed') {
    const w = Math.max(1, window.innerWidth || 390);
    const h = Math.max(1, window.innerHeight || 844);
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    if (width !== w || height !== h || pixelRatio !== ratio) {
      width = w;
      height = h;
      pixelRatio = ratio;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      syncHudSurfaceSize(width * pixelRatio, height * pixelRatio);
    }
    const vp = viewportRect(width, height);
    const regions = resolveSafeRegions(vp, snapshot, sceneName);
    lastRegions = regions;
    box = computeSafeBox(regions, null, sceneName, {
      minWidth: Math.min(180, width * 0.48),
      minHeight: Math.min(160, height * 0.45),
      fallbackToSafe: true,
    });
    const safe = regions.safe;
    headerBand = centeredBand(safe.top, safe.top + 108, regions);
    layoutRev += 1;
    lastHudKey = '';
  }

  function drawHud(model, { immediate = false } = {}) {
    if (!box || !width || !height || !lastRegions) return;
    const now = performance.now();
    const safe = lastRegions.safe;
    const isFeed = model.mode === 'feed';
    const isOver = !isFeed && model.phase === 'gameover';

    // Compute symmetrically centered entry / retry hitboxes via safe-layout.js!
    entryRect = null;
    retryRect = null;
    if (isFeed && model.entry) {
      const btnH = Math.max(52, Math.round(width * 96 / 720));
      const btnW = Math.min(238, Math.max(150, box.right - box.left - 24));
      const bottomGap = Math.max(18, Math.round(width * 34 / 720));
      const placed = placeCenteredHitbox({
        width: btnW,
        height: btnH,
        preferredY: safe.bottom - btnH / 2 - bottomGap,
        hardMinWidth: Math.min(btnW, 118),
        minHeight: btnH,
        bottomGap,
      }, lastRegions);
      entryRect = { x: placed.x, y: placed.y, width: placed.width, height: placed.height };
    }
    if (isOver) {
      const btnH = 54;
      const btnW = Math.min(220, Math.max(150, box.right - box.left - 32));
      const placed = placeCenteredHitbox({
        width: btnW,
        height: btnH,
        preferredY: (safe.top + safe.bottom) * 0.58,
        hardMinWidth: 130,
        minHeight: btnH,
        bottomGap: 14,
      }, lastRegions);
      retryRect = { x: placed.x, y: placed.y, width: placed.width, height: placed.height };
    }

    const metersInt = isFeed ? 0 : Math.round(model.meters);
    const weightInt = Math.round(model.weightKg);
    const key = `${model.mode}|${model.phase}|${metersInt}|${weightInt}|${isFeed ? 0 : model.closeCount}|${model.callout}|${Boolean(model.entry?.pressed)}|${font}|${width}x${height}|${layoutRev}`;
    if (key === lastHudKey) return;
    if (!immediate && now - lastHudDrawAt < 180) return;
    lastHudKey = key;
    lastHudDrawAt = now;

    hud.setTransform(hudCanvas.width / width, 0, 0, hudCanvas.height / height, 0, 0);
    hud.clearRect(0, 0, width, height);

    const topBand = headerBand || { left: box.left, top: box.top, right: box.right, width: box.right - box.left, cx: (box.left + box.right) / 2 };
    const availW = Math.max(60, topBand.width - 16);

    hud.textAlign = 'center';
    hud.textBaseline = 'middle';

    if (isFeed) {
      // Comic Feed header: bold Chinese title + weight-burn hook ribbon!
      const titleY = topBand.top + 32;
      hud.font = `900 34px ${font}`;
      hud.lineWidth = 6;
      hud.strokeStyle = '#110c1c';
      hud.strokeText('掉猪高速路', topBand.cx, titleY, availW);
      hud.fillStyle = '#fffef5';
      hud.fillText('掉猪高速路', topBand.cx, titleY, availW);

      const pillW = Math.min(availW, 214);
      const pillH = 26;
      const pillX = topBand.cx - pillW / 2;
      const pillY = topBand.top + 56;
      drawRoundedRect(hud, pillX, pillY, pillW, pillH, 5);
      hud.fillStyle = '#ffe438';
      hud.fill();
      hud.lineWidth = 2.5;
      hud.strokeStyle = '#110c1c';
      hud.stroke();
      hud.fillStyle = '#110c1c';
      hudLayer.drawFittedText(
        `当前 ${weightInt}KG · 轻点急闪甩肉`,
        topBand.cx,
        pillY + pillH / 2,
        pillW - 12,
        pillH - 4,
        { fontSize: 13, minFontSize: 10, fontWeight: '800', fontFamily: font, maxLines: 1 },
      );
    } else {
      // Detail active HUD: crisp distance + weight + close calls
      const mY = topBand.top + 28;
      hud.font = `900 40px ${font}`;
      hud.lineWidth = 6;
      hud.strokeStyle = '#110c1c';
      hud.strokeText(`${metersInt} m`, topBand.cx, mY, availW);
      hud.fillStyle = '#fffef5';
      hud.fillText(`${metersInt} m`, topBand.cx, mY, availW);

      const statText = `${weightInt} KG  ·  惊险 ${model.closeCount}`;
      hud.font = `800 15px ${font}`;
      hud.lineWidth = 4;
      hud.strokeStyle = '#110c1c';
      hud.strokeText(statText, topBand.cx, topBand.top + 60, availW);
      hud.fillStyle = weightInt <= 85 ? '#5effa8' : '#ff98b8';
      hud.fillText(statText, topBand.cx, topBand.top + 60, availW);

      if (!isOver) {
        const hintY = safe.bottom - 20;
        const hintBand = centeredBand(hintY - 16, hintY + 16, lastRegions);
        hud.font = `700 12px ${font}`;
        hud.lineWidth = 3.5;
        hud.strokeStyle = '#110c1c';
        hud.strokeText('左右拖变道 · 上跳 · 下滑钻车底', hintBand.cx, hintY, Math.max(80, hintBand.width - 12));
        hud.fillStyle = 'rgba(255,254,245,0.92)';
        hud.fillText('左右拖变道 · 上跳 · 下滑钻车底', hintBand.cx, hintY, Math.max(80, hintBand.width - 12));
      }
    }

    // Dynamic callout stamp (centered safely)
    if (model.callout && !isOver) {
      const cy = safe.top + (safe.bottom - safe.top) * 0.27;
      const cBand = centeredBand(cy - 22, cy + 22, lastRegions);
      hud.font = `900 22px ${font}`;
      hud.lineWidth = 5;
      hud.strokeStyle = '#110c1c';
      hud.strokeText(model.callout, cBand.cx, cy, Math.max(80, cBand.width - 14));
      hud.fillStyle = '#ffe438';
      hud.fillText(model.callout, cBand.cx, cy, Math.max(80, cBand.width - 14));
    }

    // Feed custom detail entry CTA button
    if (entryRect && model.entry) {
      model.entry.draw(hudLayer, entryRect, font);
    }

    // Detail Game Over scorecard
    if (isOver && retryRect) {
      const cardW = Math.min(284, Math.max(210, box.right - box.left - 12));
      const cardH = 224;
      const cardX = retryRect.x + retryRect.width / 2 - cardW / 2;
      const cardY = retryRect.y - 148;
      drawRoundedRect(hud, cardX, cardY, cardW, cardH, 12);
      hud.fillStyle = '#0b784e';
      hud.fill();
      hud.lineWidth = 4;
      hud.strokeStyle = '#110c1c';
      hud.stroke();

      const cx = cardX + cardW / 2;
      hud.fillStyle = '#ffe438';
      hud.font = `900 13px ${font}`;
      hud.fillText('逃跑成绩单', cx, cardY + 28, cardW - 24);
      hud.fillStyle = '#fffef5';
      hud.font = `900 30px ${font}`;
      hud.fillText(`140 → ${weightInt} KG`, cx, cardY + 64, cardW - 24);
      hud.fillStyle = '#d4ffe8';
      hud.font = `700 15px ${font}`;
      hud.fillText(`狂奔 ${metersInt} 米 · 最佳 ${model.bestMeters} 米`, cx, cardY + 102, cardW - 24);

      drawRoundedRect(hud, retryRect.x, retryRect.y, retryRect.width, retryRect.height, 8);
      hud.fillStyle = '#ffe438';
      hud.fill();
      hud.lineWidth = 3.5;
      hud.strokeStyle = '#110c1c';
      hud.stroke();
      hud.fillStyle = '#110c1c';
      hudLayer.drawFittedText('再来一局', retryRect.x + retryRect.width / 2, retryRect.y + retryRect.height / 2, retryRect.width - 16, retryRect.height - 8, {
        fontSize: 20,
        minFontSize: 14,
        fontWeight: '900',
        fontFamily: font,
        maxLines: 1,
      });
    }

    texture.needsUpdate = true;
  }

  function input(event) {
    const uv = pointerToCanvasUV(event);
    if (!uv || !box || !width || !height) {
      return { inside: false, entryHit: false, retryHit: false, x: 0, y: 0, width: width || 390 };
    }
    const x = uv.x * width;
    const y = uv.y * height;
    const inside = lastRegions
      ? isPointInteractive({ x, y }, lastRegions)
      : (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom);
    const entryHit = Boolean(
      entryRect && x >= entryRect.x && x <= entryRect.x + entryRect.width &&
      y >= entryRect.y && y <= entryRect.y + entryRect.height,
    );
    const retryHit = Boolean(
      retryRect && x >= retryRect.x && x <= retryRect.x + retryRect.width &&
      y >= retryRect.y && y <= retryRect.y + retryRect.height,
    );
    return { inside, entryHit, retryHit, x, y, width };
  }

  function render() {
    if (contextLost) return false;
    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(overlay, overlayCamera);
    return Boolean(box && width && height);
  }

  function dispose() {
    canvas.removeEventListener('webglcontextlost', onContextLost, false);
    canvas.removeEventListener('webglcontextrestored', onContextRestored, false);
    texture.dispose();
    overlayMesh.geometry.dispose();
    overlayMesh.material.dispose();
    renderer.dispose();
  }

  return {
    scene,
    camera,
    setFont(v) { font = v; lastHudKey = ''; },
    layout,
    drawHud,
    input,
    render,
    dispose,
  };
}
