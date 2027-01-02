/**
 * Feed scene — vertical portrait, single independent tap ONLY (no drag/swipe).
 * Tap anywhere on the motorway to weave/hop oncoming traffic & burn weight live,
 * or tap the themed self-drawn comic CTA button to enter full motorway mode!
 */
export function createFeed(world, refreshHud) {
  let press = null;
  let lastPointerTapAt = -Infinity;
  const TAP_SLOP = 36;
  const TAP_TIME = 2500;

  const detailEntry = {
    get pressed() { return Boolean(press?.entry && !press.moved); },
    draw(layer, rect, font) {
      const { ctx, drawRoundedRect } = layer;
      const { x, y, width, height } = rect;
      const pressed = this.pressed;
      const dx = pressed ? 2 : 0;
      const dy = pressed ? 2 : 0;

      // Hard comic drop shadow
      drawRoundedRect(ctx, x + 5, y + 5, width, height, 10);
      ctx.fillStyle = '#110c1c';
      ctx.fill();

      // Bold hazard yellow comic button body
      drawRoundedRect(ctx, x + dx, y + dy, width, height, 10);
      ctx.fillStyle = pressed ? '#f5b800' : '#ffe438';
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#110c1c';
      ctx.stroke();

      ctx.fillStyle = '#110c1c';
      layer.drawFittedText(
        '狂飙进入完整高速 ▶',
        x + dx + width / 2,
        y + dy + height / 2,
        Math.max(32, width - 16),
        Math.max(20, height - 10),
        {
          fontSize: 19,
          minFontSize: 13,
          fontWeight: '900',
          fontFamily: font,
          lineHeight: 1.15,
          maxLines: 1,
        },
      );
    },
  };

  function triggerTap() {
    world.feedDodgeTap();
    refreshHud({ immediate: true });
  }

  return {
    name: 'feed',
    detailEntry,
    mount() {
      press = null;
      world.sim.mode = 'feed';
      world.sim.phase = 'playing';
    },
    unmount() {
      press = null;
    },
    cancel() {
      press = null;
    },
    update(dt) {
      world.update(dt);
    },
    input(type, hit, event) {
      const ts = typeof event.timeStamp === 'number' ? event.timeStamp : performance.now();
      if (type === 'pointerdown') {
        if (hit.inside || hit.entryHit) {
          press = {
            id: event.pointerId ?? 0,
            x: hit.x,
            y: hit.y,
            time: ts,
            moved: false,
            entry: hit.entryHit,
          };
          if (hit.entryHit) refreshHud({ immediate: true });
        }
        return null;
      }
      if (type === 'pointermove' || type === 'pointerup' || type === 'pointercancel') {
        const pid = event.pointerId ?? 0;
        if (!press || pid !== press.id) return null;
        if (!press.moved && Math.hypot(hit.x - press.x, hit.y - press.y) > TAP_SLOP) {
          press.moved = true;
          if (press.entry) refreshHud({ immediate: true });
        }
        if (press.entry) {
          const activate = type === 'pointerup' && hit.entryHit && !press.moved && ts - press.time <= TAP_TIME;
          if (type === 'pointerup' || type === 'pointercancel') {
            press = null;
            refreshHud({ immediate: true });
          }
          return activate ? 'enter-detail' : null;
        }
        if (type === 'pointerup' && !press.moved && ts - press.time <= TAP_TIME && hit.inside && !hit.entryHit) {
          lastPointerTapAt = ts;
          triggerTap();
        }
        if (type === 'pointerup' || type === 'pointercancel') press = null;
        return null;
      }
      if (type === 'click' && ts - lastPointerTapAt > 140) {
        if (hit.entryHit) return 'enter-detail';
        if (hit.inside) triggerTap();
      }
      return null;
    },
  };
}
