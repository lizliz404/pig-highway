import { ROAD_HALF_X } from '../world.js';

/**
 * Detail scene — full continuous 1:1 thumb-glide steering, swipe-up/tap jump,
 * swipe-down belly-slide under oncoming semis, and Game Over scorecard + cloud best.
 */
export function createDetail(world, refreshHud, saveProgress) {
  let drag = null;
  let lastClickAt = -Infinity;
  let wasOver = false;

  function cancel() {
    drag = null;
    world.sim.touchTargetX = null;
  }

  return {
    name: 'detail',
    mount() {
      cancel();
      world.sim.mode = 'detail';
      if (world.sim.phase === 'gameover') world.resetRun();
      wasOver = false;
      refreshHud({ immediate: true });
    },
    unmount() {
      cancel();
    },
    cancel,
    update(dt) {
      world.update(dt);
      const isOver = world.sim.phase === 'gameover';
      if (isOver && !wasOver) {
        wasOver = true;
        saveProgress?.();
        refreshHud({ immediate: true });
      }
    },
    input(type, hit, event) {
      const ts = typeof event.timeStamp === 'number' ? event.timeStamp : performance.now();
      const pid = event.pointerId ?? 0;

      if (world.sim.phase === 'gameover') {
        if ((type === 'pointerup' || type === 'click') && (hit.retryHit || hit.inside)) {
          if (type === 'click' && ts - lastClickAt < 180) return null;
          lastClickAt = ts;
          world.resetRun();
          wasOver = false;
          refreshHud({ immediate: true });
        }
        return null;
      }

      if (type === 'pointerdown' && hit.inside) {
        drag = {
          id: pid,
          startX: hit.x,
          startY: hit.y,
          startPigX: world.sim.pigX,
          time: ts,
          moved: false,
          slid: false,
        };
        return null;
      }
      if (!drag || pid !== drag.id) return null;

      if (type === 'pointermove') {
        const dx = hit.x - drag.startX;
        const dy = hit.y - drag.startY;
        if (Math.hypot(dx, dy) > 10) drag.moved = true;
        const scale = (ROAD_HALF_X * 2) / Math.max(240, Math.min(hit.width, 420));
        world.sim.touchTargetX = drag.startPigX + dx * scale;
        if (dy > 32 && Math.abs(dy) > Math.abs(dx) * 0.72 && !drag.slid) {
          drag.slid = true;
          world.slide();
          refreshHud({ immediate: true });
        }
        return null;
      }
      if (type === 'pointerup') {
        const dy = hit.y - drag.startY;
        const dtMs = ts - drag.time;
        const moved = drag.moved;
        drag = null;
        world.sim.touchTargetX = null;
        if ((dy < -28 && dtMs < 380) || (!moved && dtMs < 280)) {
          world.jump();
          refreshHud({ immediate: true });
        }
        return null;
      }
      if (type === 'pointercancel') {
        cancel();
      }
      return null;
    },
  };
}
