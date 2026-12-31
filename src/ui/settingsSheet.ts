/**
 * Studio Minimalist AAA Settings Drawer (vendored from `_system/shell-kit/settingsSheet.ts`
 * with Highway Pig real/comic theming and mid-run pause actions).
 */

export type ShellLang = 'zh-CN' | 'en';
export type ShellSpeed = 'normal' | 'fast';
export type ShellQuality = 'auto' | 'low';

export interface ShellSettingsState {
  musicEnabled: boolean;
  sfxEnabled: boolean;
  lang: ShellLang;
  speed: ShellSpeed;
  quality: ShellQuality;
}

export interface ShellSettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEFAULT_SETTINGS_STATE: ShellSettingsState = {
  musicEnabled: true,
  sfxEnabled: true,
  lang: 'en',
  speed: 'normal',
  quality: 'auto',
};

export const SETTINGS_LABELS = {
  'zh-CN': {
    title: '设置',
    music: '音乐',
    sfx: '音效',
    lang: '语言',
    speed: '速度',
    quality: '画质',
    on: '开',
    off: '关',
    normal: '标准',
    fast: '加速',
    auto: '自动',
    low: '省电',
    restart: '重新开始',
    returnTitle: '返回标题',
    close: '关闭',
  },
  en: {
    title: 'Settings',
    music: 'Music',
    sfx: 'SFX',
    lang: 'Language',
    speed: 'Speed',
    quality: 'Quality',
    on: 'On',
    off: 'Off',
    normal: '1×',
    fast: '2×',
    auto: 'Auto',
    low: 'Lite',
    restart: 'Restart',
    returnTitle: 'Title',
    close: 'Close',
  },
} as const;

export interface CreateSettingsModelOptions {
  storage?: ShellSettingsStorage;
  storageKey?: string;
}

export interface SettingsModel {
  getState(): ShellSettingsState;
  update(patch: Partial<ShellSettingsState>): ShellSettingsState;
  toggleMusic(): ShellSettingsState;
  toggleSfx(): ShellSettingsState;
  setLang(lang: ShellLang): ShellSettingsState;
  setSpeed(speed: ShellSpeed): ShellSettingsState;
  setQuality(quality: ShellQuality): ShellSettingsState;
  subscribe(listener: (state: ShellSettingsState) => void): () => void;
}

function normalizeState(
  raw: Partial<ShellSettingsState> | null | undefined,
  fallback: ShellSettingsState,
): ShellSettingsState {
  return {
    musicEnabled: typeof raw?.musicEnabled === 'boolean' ? raw.musicEnabled : fallback.musicEnabled,
    sfxEnabled: typeof raw?.sfxEnabled === 'boolean' ? raw.sfxEnabled : fallback.sfxEnabled,
    lang: raw?.lang === 'en' || raw?.lang === 'zh-CN' ? raw.lang : fallback.lang,
    speed: raw?.speed === 'fast' || raw?.speed === 'normal' ? raw.speed : fallback.speed,
    quality: raw?.quality === 'low' || raw?.quality === 'auto' ? raw.quality : fallback.quality,
  };
}

export function createSettingsModel(
  initial: Partial<ShellSettingsState> = {},
  options: CreateSettingsModelOptions = {},
): SettingsModel {
  const storageKey = options.storageKey ?? 'studio_shell_settings_v1';
  const base = normalizeState(initial, DEFAULT_SETTINGS_STATE);
  let state: ShellSettingsState = base;

  if (options.storage) {
    try {
      const saved = options.storage.getItem(storageKey);
      if (saved) {
        state = normalizeState(JSON.parse(saved) as Partial<ShellSettingsState>, base);
      }
    } catch {
      state = base;
    }
  }

  const listeners = new Set<(s: ShellSettingsState) => void>();

  const persistAndNotify = () => {
    if (options.storage) {
      try {
        options.storage.setItem(storageKey, JSON.stringify(state));
      } catch {
        // Ignore storage errors inside restricted sandboxes.
      }
    }
    const snap = { ...state };
    for (const cb of listeners) cb(snap);
    return snap;
  };

  const update = (patch: Partial<ShellSettingsState>) => {
    state = normalizeState({ ...state, ...patch }, state);
    return persistAndNotify();
  };

  return {
    getState: () => ({ ...state }),
    update,
    toggleMusic: () => update({ musicEnabled: !state.musicEnabled }),
    toggleSfx: () => update({ sfxEnabled: !state.sfxEnabled }),
    setLang: (lang) => update({ lang }),
    setSpeed: (speed) => update({ speed }),
    setQuality: (quality) => update({ quality }),
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export interface SettingsRenderHelpers {
  addRow(labelText: string, control: HTMLElement, extraClass?: string): HTMLElement;
  makeSegmented<T extends string>(
    options: Array<{ value: T; label: string; id?: string; dataset?: Record<string, string>; ariaLabel?: string; html?: string; title?: string }>,
    current: T,
    onPick: (value: T) => void,
    extraClass?: string,
  ): HTMLElement;
  requestClose(): void;
}

export interface MountSettingsSheetOptions {
  model: SettingsModel;
  container?: HTMLElement;
  backdropId?: string;
  closeButtonId?: string;
  closeOnEscape?: boolean;
  getHeader?: (state: ShellSettingsState) => { title: string; subtitle?: string };
  renderBody?: (grid: HTMLElement, state: ShellSettingsState, helpers: SettingsRenderHelpers) => void;
  renderFooter?: (footer: HTMLElement, state: ShellSettingsState, helpers: SettingsRenderHelpers) => boolean;
  getNote?: (state: ShellSettingsState) => string;
  onRequestClose?: () => void;
  onClose?: () => void;
}

export interface SettingsSheetController {
  open(): void;
  close(): void;
  toggle(): void;
  isOpen(): boolean;
  refresh(): void;
  destroy(): void;
}

function makeSegmented<T extends string>(
  opts: Array<{
    value: T;
    label: string;
    id?: string;
    dataset?: Record<string, string>;
    ariaLabel?: string;
    html?: string;
    title?: string;
  }>,
  current: T,
  onPick: (value: T) => void,
  extraClass = '',
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = extraClass ? `sk-seg ${extraClass}` : 'sk-seg';
  for (const opt of opts) {
    const btn = document.createElement('button');
    btn.type = 'button';
    if (opt.id) btn.id = opt.id;
    if (opt.dataset) {
      for (const [k, v] of Object.entries(opt.dataset)) btn.dataset[k] = v;
    }
    if (opt.ariaLabel) btn.setAttribute('aria-label', opt.ariaLabel);
    if (opt.title) btn.title = opt.title;
    if (opt.html) btn.innerHTML = opt.html;
    else btn.textContent = opt.label;
    const active = opt.value === current;
    btn.setAttribute('aria-pressed', String(active));
    btn.classList.toggle('is-active', active);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onPick(opt.value);
    });
    wrap.appendChild(btn);
  }
  return wrap;
}

export function mountSettingsSheet(options: MountSettingsSheetOptions): SettingsSheetController {
  let openState = false;
  if (typeof document === 'undefined') {
    return {
      open: () => { openState = true; },
      close: () => { openState = false; },
      toggle: () => { openState = !openState; },
      isOpen: () => openState,
      refresh: () => {},
      destroy: () => { openState = false; },
    };
  }

  const backdrop = document.createElement('div');
  backdrop.className = 'sk-sheet-backdrop';
  if (options.backdropId) backdrop.id = options.backdropId;
  backdrop.dataset.open = 'false';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  const sheet = document.createElement('div');
  sheet.className = 'sk-sheet settings-sheet';
  backdrop.appendChild(sheet);

  const requestClose = () => {
    if (options.onRequestClose) options.onRequestClose();
    else close();
  };

  const render = (state: ShellSettingsState) => {
    const t = SETTINGS_LABELS[state.lang];
    const head = options.getHeader ? options.getHeader(state) : { title: t.title, subtitle: '' };
    backdrop.setAttribute('aria-label', head.title);
    sheet.replaceChildren();

    const header = document.createElement('div');
    header.className = 'sk-sheet__header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'sk-sheet__title-wrap';
    const title = document.createElement('h2');
    title.className = 'sk-sheet__title';
    title.textContent = head.title;
    titleWrap.appendChild(title);
    if (head.subtitle) {
      const sub = document.createElement('div');
      sub.className = 'sk-sheet__subtitle';
      sub.textContent = head.subtitle;
      titleWrap.appendChild(sub);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sk-sheet__close';
    if (options.closeButtonId) closeBtn.id = options.closeButtonId;
    closeBtn.setAttribute('aria-label', t.close);
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      requestClose();
    });

    header.append(titleWrap, closeBtn);
    sheet.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'sk-sheet__grid';

    const addRow = (labelText: string, control: HTMLElement, extraClass = '') => {
      const row = document.createElement('div');
      row.className = extraClass ? `sk-sheet__row ${extraClass}` : 'sk-sheet__row';
      const label = document.createElement('span');
      label.className = 'sk-sheet__label';
      label.textContent = labelText;
      row.append(label, control);
      grid.appendChild(row);
      return row;
    };

    const helpers: SettingsRenderHelpers = {
      addRow,
      makeSegmented,
      requestClose,
    };

    if (options.renderBody) {
      options.renderBody(grid, state, helpers);
    } else {
      addRow(
        t.sfx,
        makeSegmented(
          [{ value: 'on', label: t.on }, { value: 'off', label: t.off }],
          state.sfxEnabled ? 'on' : 'off',
          (v) => options.model.update({ sfxEnabled: v === 'on' }),
        ),
      );
      addRow(
        t.lang,
        makeSegmented<ShellLang>(
          [{ value: 'zh-CN', label: '中文' }, { value: 'en', label: 'EN' }],
          state.lang,
          (v) => options.model.setLang(v),
        ),
      );
    }
    sheet.appendChild(grid);

    const footer = document.createElement('div');
    footer.id = 'pause-footer';
    footer.className = 'sk-sheet__footer';
    const hasFooter = options.renderFooter ? options.renderFooter(footer, state, helpers) : false;
    footer.hidden = !hasFooter;
    sheet.appendChild(footer);

    if (options.getNote) {
      const text = options.getNote(state);
      if (text) {
        const note = document.createElement('p');
        note.className = 'sk-sheet__note';
        note.textContent = text;
        sheet.appendChild(note);
      }
    }
  };

  const refresh = () => render(options.model.getState());

  const open = () => {
    openState = true;
    refresh();
    backdrop.dataset.open = 'true';
    backdrop.classList.add('visible');
  };

  const close = () => {
    if (!openState) return;
    openState = false;
    backdrop.dataset.open = 'false';
    backdrop.classList.remove('visible');
    options.onClose?.();
  };

  const onBackdropClick = (e: MouseEvent) => {
    if (e.target === backdrop && openState) requestClose();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (options.closeOnEscape !== false && openState && e.key === 'Escape') requestClose();
  };

  backdrop.addEventListener('click', onBackdropClick);
  window.addEventListener('keydown', onKeyDown);
  const unsub = options.model.subscribe(render);

  refresh();
  (options.container || document.body).appendChild(backdrop);

  return {
    open,
    close,
    toggle: () => (openState ? close() : open()),
    isOpen: () => openState,
    refresh,
    destroy() {
      unsub();
      backdrop.removeEventListener('click', onBackdropClick);
      window.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
    },
  };
}
