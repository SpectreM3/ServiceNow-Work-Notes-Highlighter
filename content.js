/**
 * ServiceNow Work Notes Highlighter
 * Version: 1.0.0
 * https://github.com/your-username/sn-worknotes-highlighter
 *
 * Applies a yellow background to Work Notes (Private) fields in ServiceNow CSM
 * so agents can instantly distinguish internal notes from customer-facing comments.
 *
 * Works on two surfaces:
 *   1. The Compose editor when the "Work notes (Private)" tab is active
 *   2. Work note cards in the activity feed
 *
 * Implementation notes:
 *   - ServiceNow renders activity tiles as Web Components with open Shadow DOM.
 *     Standard DOM queries cannot cross shadow boundaries, so this script walks
 *     each shadow root explicitly and injects a scoped <style> tag inside it.
 *   - The MutationObserver is attached to every shadow root discovered (not just
 *     document.body) because shadow DOM mutations don't bubble to the light DOM.
 *   - Activity feed detection requires "Work notes •" (with bullet character) in
 *     the text fallback to avoid false positives on form field labels.
 */

(function () {
  'use strict';

  const YELLOW         = '#FFFACD';
  const HIGHLIGHT_ATTR = 'data-wn-highlighted';
  const STYLE_TAG_ID   = 'wn-injected-style';

  // Scoped CSS injected directly into each work note shadow root.
  // Targets the marked card and all visible descendants in one rule,
  // overriding ServiceNow's constructed stylesheets with !important.
  const SHADOW_CSS = `
    [${HIGHLIGHT_ATTR}="true"],
    [${HIGHLIGHT_ATTR}="true"] *:not(img):not(svg):not(button):not([role="toolbar"]) {
      background-color: ${YELLOW} !important;
    }
  `;

  // ─── Utilities ───────────────────────────────────────────────────────────────

  function setYellow(el) {
    if (!el) return;
    el.style.setProperty('background-color', YELLOW, 'important');
    el.setAttribute(HIGHLIGHT_ATTR, 'true');
  }

  function debounce(fn, ms) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), ms);
    };
  }

  // ─── Shadow DOM traversal ────────────────────────────────────────────────────

  const observedRoots = new WeakSet();

  function walkShadowRoots(root, callback) {
    for (const el of root.querySelectorAll('*')) {
      if (!el.shadowRoot) continue;
      const sr = el.shadowRoot;
      callback(sr);
      // Attach observer to each shadow root so async-rendered content
      // (journal tiles, etc.) is caught — shadow mutations don't bubble.
      if (!observedRoots.has(sr)) {
        mutationObserver.observe(sr, {
          childList      : true,
          subtree        : true,
          attributes     : true,
          attributeFilter: ['class', 'aria-selected', 'aria-expanded', 'aria-label']
        });
        observedRoots.add(sr);
      }
      walkShadowRoots(sr, callback);
    }
  }

  // Climbs from any descendant to the shadow root's direct child (the card root),
  // regardless of component name or element type.
  function getCardRoot(el, shadowRoot) {
    let node = el;
    while (node && node.parentNode && node.parentNode !== shadowRoot) {
      node = node.parentNode;
    }
    return node && node !== shadowRoot ? node : null;
  }

  // ─── Activity feed ───────────────────────────────────────────────────────────

  function injectStyleIntoShadowRoot(shadowRoot) {
    if (shadowRoot.querySelector('#' + STYLE_TAG_ID)) return;
    const style = document.createElement('style');
    style.id    = STYLE_TAG_ID;
    style.textContent = SHADOW_CSS;
    shadowRoot.appendChild(style);
  }

  // Returns true if a card element represents a work note.
  // Uses three independent signals so detection works across ServiceNow versions.
  function isWorkNoteCard(el) {
    const label = el.getAttribute('aria-label') || '';
    if (/work\s*notes?\b/i.test(label)) return true;
    if (el.querySelector('.tag-value-local, [aria-label="Internal" i]')) return true;
    const header = el.querySelector('header, [class*="card-header"], [class*="header-wrap"]');
    if (header && /work\s*notes?\s*[•·]/i.test(header.textContent)) return true;
    return false;
  }

  function applyToShadowRoot(shadowRoot) {
    let found = false;

    // Primary: target <article> elements directly — works across all
    // ServiceNow component names (journal-tile, sn-csm-journal-activity-tile, etc.)
    shadowRoot.querySelectorAll('article').forEach(article => {
      if (article.getAttribute(HIGHLIGHT_ATTR) || !isWorkNoteCard(article)) return;
      article.setAttribute(HIGHLIGHT_ATTR, 'true');
      found = true;
    });

    // Secondary: for div-based card roots, find the Internal badge and
    // climb to the shadow root's top-level element.
    if (!found) {
      shadowRoot.querySelectorAll('.tag-value-local, [aria-label="Internal" i]').forEach(el => {
        const card = getCardRoot(el, shadowRoot);
        if (card && !card.getAttribute(HIGHLIGHT_ATTR)) {
          card.setAttribute(HIGHLIGHT_ATTR, 'true');
          found = true;
        }
      });
    }

    // Tertiary: text fallback. Bullet character required — "Work notes •" —
    // to avoid matching form field labels like "Work notes list".
    if (!found) {
      shadowRoot.querySelectorAll('span, small, div').forEach(el => {
        if (el.children.length > 4) return;
        if (!/^Work notes\s*[•·]/i.test(el.textContent.trim())) return;
        const card = getCardRoot(el, shadowRoot) || el.closest('article');
        if (card && !card.getAttribute(HIGHLIGHT_ATTR)) {
          card.setAttribute(HIGHLIGHT_ATTR, 'true');
          found = true;
        }
      });
    }

    if (found) injectStyleIntoShadowRoot(shadowRoot);
  }

  function highlightActivityEntries() {
    walkShadowRoots(document.body, applyToShadowRoot);
  }

  // ─── Compose editor ──────────────────────────────────────────────────────────

  function highlightComposeEditor() {
    applyToCompose(document);
    walkShadowRoots(document.body, applyToCompose);
  }

  function applyToCompose(root) {
    // Placeholder attribute is specific to input areas and safe to match broadly.
    // aria-label is excluded — it also matches tabs, labels, and section headings.
    root.querySelectorAll(
      '[placeholder*="Work note" i], [data-placeholder*="Work note" i]'
    ).forEach(setYellow);

    // Active ARIA tab → controlled panel → editor
    root.querySelectorAll('[role="tab"]').forEach(tab => {
      if (!/work\s*note/i.test(tab.textContent)) return;
      if (tab.getAttribute('aria-selected') !== 'true' &&
          !tab.classList.contains('active') &&
          !tab.classList.contains('is-selected')) return;
      const panelId = tab.getAttribute('aria-controls');
      const panel   = panelId
        ? (root.getElementById ? root.getElementById(panelId) : root.querySelector('#' + panelId))
        : null;
      const editor  = panel && findEditor(panel);
      if (editor) setYellow(editor);
    });

    // Non-ARIA active tabs (class-based activation)
    root.querySelectorAll('.nav-link.active, .tab_header_option.active').forEach(tab => {
      if (!/work\s*note/i.test(tab.textContent)) return;
      const container = tab.closest(
        'form, [class*="compose"], [class*="tab-content"], section, .panel, .widget'
      );
      const editor = container && findEditor(container);
      if (editor) setYellow(editor);
    });

    // Editor inside a tabpanel whose controlling tab mentions Work notes
    root.querySelectorAll('[contenteditable="true"], .ql-editor, textarea').forEach(editor => {
      const panel = editor.closest('[role="tabpanel"], .tab-pane');
      if (!panel || !panel.id) return;
      const tab = root.querySelector && root.querySelector(
        `[aria-controls="${panel.id}"], [href="#${panel.id}"], [data-target="#${panel.id}"]`
      );
      if (tab && /work\s*note/i.test(tab.textContent)) setYellow(editor);
    });
  }

  function findEditor(container) {
    return container.querySelector('[contenteditable="true"]') ||
           container.querySelector('.ql-editor')              ||
           container.querySelector('textarea');
  }

  // ─── Tab switch ──────────────────────────────────────────────────────────────

  function resetComposeEditors() {
    const sel   = `[contenteditable][${HIGHLIGHT_ATTR}], textarea[${HIGHLIGHT_ATTR}], .ql-editor[${HIGHLIGHT_ATTR}]`;
    const reset = el => { el.style.removeProperty('background-color'); el.removeAttribute(HIGHLIGHT_ATTR); };
    document.querySelectorAll(sel).forEach(reset);
    walkShadowRoots(document.body, sr => sr.querySelectorAll(sel).forEach(reset));
  }

  // ─── Orchestration ───────────────────────────────────────────────────────────

  function run() {
    highlightComposeEditor();
    highlightActivityEntries();
  }

  document.addEventListener('click', function (e) {
    const tab = e.target.closest('[role="tab"], .nav-link, .tab_header_option');
    if (!tab) return;
    resetComposeEditors();
    setTimeout(run, 200);
  }, true);

  const mutationObserver = new MutationObserver(debounce(run, 350));
  mutationObserver.observe(document.body, {
    childList      : true,
    subtree        : true,
    attributes     : true,
    attributeFilter: ['class', 'aria-selected', 'aria-expanded', 'aria-label']
  });

  // Run immediately, then retry for async-rendered shadow DOM content.
  run();
  setTimeout(run, 600);
  setTimeout(run, 2000);

})();
