export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

export interface InputCallbacks {
  onSwipe: (dir: SwipeDirection) => void;
  onPauseToggle: () => void;
  onUserGesture?: () => void;
}

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export class TempleInputController {
  private targetEl: HTMLElement;
  private callbacks: InputCallbacks;

  // Touch swipe state
  private activeTouchId: number | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchStartTime = 0;

  // Mouse/pointer drag swipe state
  private pointerDown = false;
  private pointerStartX = 0;
  private pointerStartY = 0;

  // Continuous keyboard hold state (A/D or Left/Right for smooth analog drift)
  private heldLeft = false;
  private heldRight = false;

  // Mobile motion tilt state (DeviceOrientation)
  private tiltEnabled = false;
  private tiltSupported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
  private tiltCalibratedBase: number | null = null;
  private tiltNormalized = 0; // -1 (full left) to +1 (full right)
  private rawGamma = 0;
  private hasOrientationData = false;

  constructor(targetEl: HTMLElement, callbacks: InputCallbacks) {
    this.targetEl = targetEl;
    this.callbacks = callbacks;
    this.bind();
  }

  public isTiltSupported(): boolean {
    return this.tiltSupported;
  }

  public isTiltEnabled(): boolean {
    return this.tiltEnabled;
  }

  public hasActiveMotionSensor(): boolean {
    return this.tiltEnabled && this.hasOrientationData;
  }

  public setTiltEnabled(enabled: boolean): void {
    this.tiltEnabled = enabled;
    if (enabled) {
      this.calibrateTilt();
    } else {
      this.tiltNormalized = 0;
    }
  }

  public calibrateTilt(): void {
    this.tiltCalibratedBase = this.hasOrientationData ? this.rawGamma : null;
    this.tiltNormalized = 0;
  }

  public async requestMotionPermission(): Promise<boolean> {
    if (!this.tiltSupported) return false;
    const devOrient = window.DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission;
    if (typeof devOrient?.requestPermission === 'function') {
      try {
        const res = await devOrient.requestPermission();
        const granted = res === 'granted';
        this.setTiltEnabled(granted);
        return granted;
      } catch {
        this.setTiltEnabled(false);
        return false;
      }
    }
    this.setTiltEnabled(true);
    return true;
  }

  public getMotionTiltAxis(): number {
    if (!this.tiltEnabled || !this.hasOrientationData) return 0;
    return this.tiltNormalized;
  }

  public getKeyboardSteerAxis(): number {
    return (this.heldRight ? 1 : 0) - (this.heldLeft ? 1 : 0);
  }

  private getScreenOrientedTilt(e: DeviceOrientationEvent): number {
    const gamma = e.gamma ?? 0;
    const beta = e.beta ?? 0;
    const angle =
      (window.screen?.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) %
      360;

    if (angle === 90 || angle === -270) return beta;
    if (angle === -90 || angle === 270) return -beta;
    if (angle === 180 || angle === -180) return -gamma;
    return gamma;
  }

  private onDeviceOrientation = (e: DeviceOrientationEvent): void => {
    if (e.gamma === null && e.beta === null) return;
    const roll = this.getScreenOrientedTilt(e);
    this.rawGamma = roll;
    this.hasOrientationData = true;

    if (!this.tiltEnabled) return;

    if (this.tiltCalibratedBase === null) {
      // Clamp neutral baseline to sensible range so flat-on-desk starts near 0
      this.tiltCalibratedBase = Math.max(-25, Math.min(25, roll));
    }

    const delta = roll - this.tiltCalibratedBase;
    const deadzone = 3.2; // degrees
    const maxTilt = 22.0; // degrees for full lateral reach

    if (Math.abs(delta) <= deadzone) {
      this.tiltNormalized = 0;
    } else {
      const sign = delta > 0 ? 1 : -1;
      const mag = Math.min(1, (Math.abs(delta) - deadzone) / (maxTilt - deadzone));
      this.tiltNormalized = sign * mag;
    }
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (e.cancelable) e.preventDefault();
    this.callbacks.onUserGesture?.();
    if (this.activeTouchId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      this.activeTouchId = t.identifier;
      this.touchStartX = t.clientX;
      this.touchStartY = t.clientY;
      this.touchStartTime = performance.now();
    }
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (e.cancelable) e.preventDefault();
    if (this.activeTouchId === null) return;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== this.activeTouchId) continue;

      const dx = t.clientX - this.touchStartX;
      const dy = t.clientY - this.touchStartY;
      const dist = Math.hypot(dx, dy);
      const elapsed = Math.max(1, performance.now() - this.touchStartTime);
      const velocity = dist / elapsed; // px/ms

      // Lower threshold for fast flicks (18px), standard 24px for steady swipes
      const threshold = velocity > 0.45 ? 18 : 24;

      if (dist >= threshold) {
        if (Math.abs(dx) > Math.abs(dy)) {
          this.callbacks.onSwipe(dx < 0 ? 'left' : 'right');
        } else {
          this.callbacks.onSwipe(dy < 0 ? 'up' : 'down');
        }
        // Re-anchor origin immediately so multi-swipes (e.g. jump -> fast-fall) chain seamlessly
        this.touchStartX = t.clientX;
        this.touchStartY = t.clientY;
        this.touchStartTime = performance.now();
      }
      break;
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.activeTouchId) {
        this.activeTouchId = null;
        break;
      }
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    this.callbacks.onUserGesture?.();
    this.pointerDown = true;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown || e.pointerType === 'touch') return;
    const dx = e.clientX - this.pointerStartX;
    const dy = e.clientY - this.pointerStartY;
    const dist = Math.hypot(dx, dy);
    if (dist >= 26) {
      if (Math.abs(dx) > Math.abs(dy)) {
        this.callbacks.onSwipe(dx < 0 ? 'left' : 'right');
      } else {
        this.callbacks.onSwipe(dy < 0 ? 'up' : 'down');
      }
      // Allow chaining drags while holding mouse button
      this.pointerStartX = e.clientX;
      this.pointerStartY = e.clientY;
    }
  };

  private onPointerUp = (): void => {
    this.pointerDown = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.heldLeft = true;
      if (!e.repeat) this.callbacks.onSwipe('left');
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.heldRight = true;
      if (!e.repeat) this.callbacks.onSwipe('right');
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
      if (!e.repeat) this.callbacks.onSwipe('up');
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      if (!e.repeat) this.callbacks.onSwipe('down');
    } else if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      this.callbacks.onPauseToggle();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.heldLeft = false;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.heldRight = false;
    }
  };

  private bind(): void {
    this.targetEl.addEventListener('touchstart', this.onTouchStart, { passive: false });
    this.targetEl.addEventListener('touchmove', this.onTouchMove, { passive: false });
    this.targetEl.addEventListener('touchend', this.onTouchEnd, { passive: true });
    this.targetEl.addEventListener('touchcancel', this.onTouchEnd, { passive: true });

    this.targetEl.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('deviceorientation', this.onDeviceOrientation);
  }

  public dispose(): void {
    this.targetEl.removeEventListener('touchstart', this.onTouchStart);
    this.targetEl.removeEventListener('touchmove', this.onTouchMove);
    this.targetEl.removeEventListener('touchend', this.onTouchEnd);
    this.targetEl.removeEventListener('touchcancel', this.onTouchEnd);

    this.targetEl.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('deviceorientation', this.onDeviceOrientation);
  }
}
