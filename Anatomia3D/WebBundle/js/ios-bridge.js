/**
 * Bidirectional JS <-> Swift bridge for the iOS WKWebView host.
 * Only activates when loaded with `?embedded=ios`.
 */
export function isEmbeddedIOS() {
  const params = new URLSearchParams(window.location.search);
  return params.get('embedded') === 'ios';
}

export function postToIOS(type, payload = {}) {
  try {
    const handler = window.webkit?.messageHandlers?.anatomyBridge;
    if (handler) {
      handler.postMessage({ type, ...payload });
    }
  } catch (err) {
    console.warn('[iOS Bridge] postMessage failed:', err);
  }
}

export function attachIOSCommands(scene) {
  window.__ANATOMY_IOS__ = {
    setSystem(system) {
      scene.loadSystem(system);
    },
    setMuscleView(view) {
      scene.setMuscleView(view);
    },
    setLanguage(lang) {
      scene.setLanguage(lang);
    },
    setMode(mode) {
      scene.setMode(mode);
    },
    setRegion(regionId) {
      scene.applyRegionFilter(regionId);
    },
    setCameraPreset(preset) {
      scene.setCameraPreset(preset);
    },
    focusOnId(id) {
      scene.focusOnId(id);
    },
    highlightById(id, state = 'selected') {
      scene.clearHighlights();
      if (id) scene.highlightById(id, state);
    },
    highlightPair(wrongId, correctId) {
      scene.clearHighlights();
      if (wrongId) scene.highlightById(wrongId, 'wrong');
      if (correctId) scene.highlightById(correctId, 'correct');
    },
    clearHighlights() {
      scene.clearHighlights();
    },
  };
}
