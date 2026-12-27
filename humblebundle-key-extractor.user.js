// ==UserScript==
// @name         Humble Bundle Key Extractor
// @namespace    https://github.com/xCymylx/userscripts/
// @version      1.6.0
// @license      MIT
// @description  Extracts Steam keys from Humble Bundle library pages. Auto-reveals unrevealed keys. Can auto-redeem keys on Steam and copy the ones you already own to share. Links from the membership page to the current month's keys.
// @author       Cymyl
// @updateURL    https://raw.githubusercontent.com/xCymylx/userscripts/main/humblebundle-key-extractor.user.js
// @downloadURL  https://raw.githubusercontent.com/xCymylx/userscripts/main/humblebundle-key-extractor.user.js
// @icon         https://www.google.com/s2/favicons?domain=humblebundle.com
// @match        https://www.humblebundle.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @connect      store.steampowered.com
// ==/UserScript==

(function () {
  'use strict';

  // ─── Detect page type ────────────────────────────────────────────────────────
  // The site is a single-page app, so the page type is re-checked as the URL changes.
  const isLibraryPage    = () => /^\/home\/library\/[^/]+/.test(location.pathname);
  const isMembershipPage = () => /^\/membership(\/|$)/.test(location.pathname);

  // ─── Utilities ───────────────────────────────────────────────────────────────
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // Tampermonkey/Violentmonkey provide GM_xmlhttpRequest; Greasemonkey 4 (Firefox) only GM.xmlHttpRequest
  const gmRequest = typeof GM_xmlhttpRequest === 'function'
    ? GM_xmlhttpRequest
    : details => GM.xmlHttpRequest(details);

  const escapeHtml = str => str.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  // ─── Shared Styles ───────────────────────────────────────────────────────────
  const style = document.createElement('style');
  style.textContent = `
    #hb-key-extractor {
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 999999;
      font-family: 'Courier New', monospace;
      font-size: 13px;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 8px;
    }

    #hb-key-btn {
      background: #1cb0f6;
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 10px 18px;
      cursor: pointer;
      font-family: inherit;
      font-size: 13px;
      font-weight: bold;
      letter-spacing: 0.05em;
      box-shadow: 0 4px 14px rgba(0,0,0,0.35);
      transition: background 0.2s, transform 0.1s;
    }
    #hb-key-btn:hover:not(:disabled) { background: #0e9cd8; transform: translateY(-1px); }
    #hb-key-btn:active:not(:disabled) { transform: translateY(0); }
    #hb-key-btn:disabled { background: #555; cursor: not-allowed; transform: none; }

    #hb-key-modal {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: #1a1a2e;
      color: #e0e0e0;
      border: 1px solid #2a2a4a;
      border-radius: 12px;
      padding: 24px;
      width: min(640px, 94vw);
      max-height: 85vh;
      box-shadow: 0 20px 60px rgba(0,0,0,0.7);
      z-index: 1000000;
      display: none;
      flex-direction: column;
      gap: 14px;
      overflow: hidden;
    }
    #hb-key-modal.visible { display: flex; }

    #hb-key-modal h2 {
      margin: 0;
      font-size: 15px;
      font-weight: bold;
      color: #1cb0f6;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    #hb-key-modal .hb-meta {
      font-size: 11px;
      color: #888;
      margin-top: -8px;
    }

    #hb-key-progress {
      font-size: 12px;
      color: #f0a500;
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 18px;
    }
    #hb-key-progress .hb-spinner {
      flex-shrink: 0;
      display: inline-block;
      width: 12px;
      height: 12px;
      border: 2px solid #f0a500;
      border-top-color: transparent;
      border-radius: 50%;
      animation: hb-spin 0.7s linear infinite;
    }
    @keyframes hb-spin { to { transform: rotate(360deg); } }

    #hb-key-textarea {
      background: #0d0d1a;
      color: #c8ffb0;
      border: 1px solid #2a2a4a;
      border-radius: 6px;
      padding: 12px;
      font-family: 'Courier New', monospace;
      font-size: 12px;
      line-height: 1.7;
      resize: vertical;
      min-height: 140px;
      max-height: 35vh;
      overflow-y: auto;
      white-space: pre;
    }

    /* Steam redeem results table */
    #hb-redeem-results {
      display: flex;
      flex-direction: column;
      gap: 6px;
      overflow-y: auto;
      max-height: 35vh;
    }
    .hb-redeem-row {
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: center;
      gap: 10px;
      background: #0d0d1a;
      border: 1px solid #2a2a4a;
      border-radius: 6px;
      padding: 8px 12px;
      font-size: 12px;
    }
    .hb-redeem-row-title { color: #e0e0e0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hb-redeem-badge {
      border-radius: 4px;
      padding: 3px 8px;
      font-size: 11px;
      font-weight: bold;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .hb-badge-ok      { background: #14532d; color: #86efac; }
    .hb-badge-owned   { background: #1e3a5f; color: #93c5fd; }
    .hb-badge-error   { background: #4c1919; color: #fca5a5; }
    .hb-badge-pending { background: #2a2a4a; color: #aaa; }

    #hb-key-modal .hb-btn-row {
      display: flex;
      gap: 10px;
      justify-content: flex-end;
      align-items: center;
      flex-wrap: wrap;
      flex-shrink: 0;
    }

    .hb-action-btn {
      background: #1cb0f6;
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 8px 16px;
      cursor: pointer;
      font-family: inherit;
      font-size: 12px;
      font-weight: bold;
      letter-spacing: 0.04em;
      transition: background 0.2s;
      white-space: nowrap;
    }
    .hb-action-btn:hover:not(:disabled) { background: #0e9cd8; }
    .hb-action-btn:disabled { background: #444; color: #888; cursor: not-allowed; }
    .hb-action-btn.secondary { background: #2a2a4a; color: #aaa; }
    .hb-action-btn.secondary:hover:not(:disabled) { background: #3a3a5a; color: #fff; }
    .hb-action-btn.danger  { background: #b91c1c; }
    .hb-action-btn.danger:hover:not(:disabled) { background: #dc2626; }
    .hb-action-btn.success { background: #22c55e; }

    /* Tabs */
    .hb-tabs {
      display: flex;
      gap: 4px;
      border-bottom: 1px solid #2a2a4a;
      padding-bottom: 0;
      flex-shrink: 0;
    }
    .hb-tab {
      background: none;
      border: none;
      border-bottom: 2px solid transparent;
      color: #888;
      cursor: pointer;
      font-family: inherit;
      font-size: 12px;
      font-weight: bold;
      letter-spacing: 0.04em;
      padding: 6px 14px 8px;
      margin-bottom: -1px;
      transition: color 0.15s, border-color 0.15s;
    }
    .hb-tab:hover { color: #ccc; }
    .hb-tab.active { color: #1cb0f6; border-bottom-color: #1cb0f6; }

    .hb-tab-panel { display: none; flex-direction: column; gap: 10px; overflow: hidden; }
    .hb-tab-panel.active { display: flex; }
    .hb-tab-panel .hb-meta { margin-top: 0; }

    #hb-key-overlay {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.6);
      z-index: 999999;
    }
    #hb-key-overlay.visible { display: block; }

  `;
  document.head.appendChild(style);

  // ─── Overlay & Modal ─────────────────────────────────────────────────────────
  const overlay = document.createElement('div');
  overlay.id = 'hb-key-overlay';
  document.body.appendChild(overlay);

  const modal = document.createElement('div');
  modal.id = 'hb-key-modal';
  document.body.appendChild(modal);

  const wrapper = document.createElement('div');
  wrapper.id = 'hb-key-extractor';
  wrapper.innerHTML = `<button id="hb-key-btn">📋 Extract Keys</button>`;
  document.body.appendChild(wrapper);

  function showModal() {
    modal.classList.add('visible');
    overlay.classList.add('visible');
  }

  function closeModal() {
    modal.classList.remove('visible');
    overlay.classList.remove('visible');
  }

  overlay.addEventListener('click', closeModal);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  // ════════════════════════════════════════════════════════════════════════════
  // STEAM SESSION — fetch sessionid cookie from Steam (needed for redeem API)
  // ════════════════════════════════════════════════════════════════════════════

  function getSteamSession() {
    return new Promise((resolve) => {
      gmRequest({
        method: 'GET',
        url: 'https://store.steampowered.com/account/registerkey',
        onload(resp) {
          const m = resp.responseText.match(/var\s+g_sessionID\s*=\s*"([^"]+)"/);
          if (m) {
            resolve({ loggedIn: true, sessionid: m[1] });
          } else {
            resolve({ loggedIn: false, sessionid: null });
          }
        },
        onerror() { resolve({ loggedIn: false, sessionid: null }); }
      });
    });
  }

  function redeemKey(key, sessionid) {
    return new Promise((resolve) => {
      gmRequest({
        method: 'POST',
        url: 'https://store.steampowered.com/account/ajaxregisterkey/',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        data: `product_key=${encodeURIComponent(key)}&sessionid=${encodeURIComponent(sessionid)}`,
        onload(resp) {
          let json;
          try { json = JSON.parse(resp.responseText); } catch { return resolve('error:Bad response'); }
          if (json.success === 1) {
            resolve('ok');
          } else {
            const code = json.purchase_result_details;
            if (code === 9)  resolve('owned');
            else if (code === 14) resolve('error:Invalid key');
            else if (code === 15) resolve('error:Activated by another account');
            else if (code === 53) resolve('error:Too many attempts — try later');
            else resolve(`error:Code ${code}`);
          }
        },
        onerror() { resolve('error:Network error'); }
      });
    });
  }

  // ════════════════════════════════════════════════════════════════════════════
  // LIBRARY PAGE
  // ════════════════════════════════════════════════════════════════════════════

  // Class names on the new site are mostly generic Tailwind utilities, so cards are
  // recognised by structure: a title plus either a "Reveal" button or a key button
  // (a button whose text sits in a truncated span). Ebook/music cards have the same shape
  // for their download format ("PDF", "MP3") but no platform icon, so they are skipped.
  function getKeyCards() {
    return Array.from(document.querySelectorAll('main .bg-card')).map(el => {
      const titleEl = el.querySelector('.text-accent.truncate');
      const platform = el.querySelector('[data-testid="platform-icons"] [aria-label]')?.getAttribute('aria-label');
      if (!titleEl || !platform) return null;
      const buttons = Array.from(el.querySelectorAll('button'));
      const keyText = el.querySelector('button span.truncate')?.textContent.trim() || '';
      return {
        title: titleEl.textContent.trim(),
        isSteam: platform === 'Steam',
        revealBtn: buttons.find(b => b.textContent.trim() === 'Reveal') || null,
        key: /^(reveal|copy gift link$)/i.test(keyText) ? '' : keyText,
      };
    }).filter(Boolean);
  }

  // Reveals keys one at a time. Returns the titles that failed to reveal.
  async function revealSteamKeys(progressEl) {
    const pageUrl = location.href;
    const titles = getKeyCards().filter(c => c.isSteam && c.revealBtn).map(c => c.title);
    const failed = [];

    for (let i = 0; i < titles.length; i++) {
      const title = titles[i];
      if (location.href !== pageUrl) break;
      progressEl.innerHTML = `<span class="hb-spinner"></span> Revealing ${i + 1} of ${titles.length}: ${escapeHtml(title)}…`;

      // Look the card up again each time, since the page may have re-rendered it
      const pending = () => getKeyCards().filter(c => c.title === title && c.isSteam && !c.key).length;
      const before = pending();
      const card = getKeyCards().find(c => c.title === title && c.isSteam && c.revealBtn);
      if (!card) continue;
      card.revealBtn.click();

      const deadline = Date.now() + 15000;
      while (pending() >= before && Date.now() < deadline) await sleep(150);
      if (pending() >= before) failed.push(title);
      else await sleep(300);
    }

    progressEl.innerHTML = '';
    return failed;
  }

  function extractKeys() {
    return getKeyCards().filter(c => c.isSteam && c.key).map(({ title, key }) => ({ title, key }));
  }

  function buildText(entries, includeNames) {
    return includeNames
      ? entries.map(e => `${e.title}: ${e.key}`).join('\n')
      : entries.map(e => e.key).join('\n');
  }

  function buildLibraryModal() {
    modal.innerHTML = `
      <h2>🎮 Key Extractor</h2>
      <div class="hb-meta" id="hb-key-count"></div>
      <div id="hb-key-progress"></div>

      <div class="hb-tabs">
        <button class="hb-tab active" data-tab="keys">Keys</button>
        <button class="hb-tab" data-tab="redeem">Redeem on Steam</button>
      </div>

      <div class="hb-tab-panel active" id="hb-panel-keys">
        <textarea id="hb-key-textarea" readonly spellcheck="false" style="display:none"></textarea>
      </div>

      <div class="hb-tab-panel" id="hb-panel-redeem">
        <div id="hb-redeem-status" style="font-size:12px;color:#888;min-height:18px;"></div>
        <div id="hb-redeem-results"></div>
      </div>

      <div class="hb-btn-row">
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#aaa;cursor:pointer;margin-right:auto;" id="hb-names-label">
          <input type="checkbox" id="hb-include-names" checked style="accent-color:#1cb0f6;"> Include game names
        </label>
        <button class="hb-action-btn secondary" id="hb-key-close">Close</button>
        <button class="hb-action-btn" id="hb-key-copy" disabled>Copy to Clipboard</button>
        <button class="hb-action-btn" id="hb-copy-owned" style="display:none">Copy Already Owned</button>
        <button class="hb-action-btn danger" id="hb-steam-redeem" disabled style="display:none">Redeem All on Steam</button>
      </div>
    `;

    let currentEntries = [];
    let ownedEntries = []; // keys Steam rejected as already owned, so still usable by someone else
    let steamSession = null;
    let redeemRunning = false;

    modal.querySelectorAll('.hb-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        modal.querySelectorAll('.hb-tab').forEach(t => t.classList.remove('active'));
        modal.querySelectorAll('.hb-tab-panel').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById(`hb-panel-${tab.dataset.tab}`).classList.add('active');

        const isRedeem = tab.dataset.tab === 'redeem';
        document.getElementById('hb-names-label').style.display = isRedeem ? 'none' : '';
        document.getElementById('hb-key-copy').style.display    = isRedeem ? 'none' : '';
        document.getElementById('hb-steam-redeem').style.display = isRedeem ? '' : 'none';
        updateOwnedBtn();
      });
    });

    function updateOwnedBtn() {
      const btn = document.getElementById('hb-copy-owned');
      const onRedeemTab = document.getElementById('hb-panel-redeem').classList.contains('active');
      btn.textContent = `Copy Already Owned (${ownedEntries.length})`;
      btn.style.display = onRedeemTab && ownedEntries.length ? '' : 'none';
    }

    function updateTextarea() {
      const includeNames = document.getElementById('hb-include-names').checked;
      document.getElementById('hb-key-textarea').value = buildText(currentEntries, includeNames);
    }

    function setCount(n, failed) {
      const parts = [n === 0 ? 'No Steam keys found on this page.' : `${n} Steam key${n !== 1 ? 's' : ''} found`];
      const other = getKeyCards().filter(c => !c.isSteam && (c.key || c.revealBtn)).length;
      if (other) parts.push(`${other} non-Steam skipped`);
      if (failed.length) parts.push(`failed to reveal: ${failed.join(', ')}`);
      document.getElementById('hb-key-count').textContent = parts.join(' · ');
    }

    function buildRedeemRows(entries) {
      const container = document.getElementById('hb-redeem-results');
      container.innerHTML = '';
      entries.forEach(e => {
        const row = document.createElement('div');
        row.className = 'hb-redeem-row';
        row.dataset.key = e.key;
        row.innerHTML = `
          <div class="hb-redeem-row-title" title="${escapeHtml(e.key)}">${escapeHtml(e.title)}</div>
          <span class="hb-redeem-badge hb-badge-pending">Pending</span>
        `;
        container.appendChild(row);
      });
    }

    function updateRedeemRow(key, status, message) {
      const row = document.querySelector(`.hb-redeem-row[data-key="${CSS.escape(key)}"]`);
      if (!row) return;
      const badge = row.querySelector('.hb-redeem-badge');
      badge.className = 'hb-redeem-badge';
      if (status === 'ok')    { badge.classList.add('hb-badge-ok');    badge.textContent = '✓ Activated'; }
      else if (status === 'owned')  { badge.classList.add('hb-badge-owned');  badge.textContent = 'Already owned'; }
      else                          { badge.classList.add('hb-badge-error');  badge.textContent = message || 'Error'; }
    }

    const mainBtn = document.getElementById('hb-key-btn');

    mainBtn.addEventListener('click', async () => {
      if (!isLibraryPage()) return;
      mainBtn.disabled = true;
      showModal();

      const progressEl = document.getElementById('hb-key-progress');
      const textarea   = document.getElementById('hb-key-textarea');
      const copyBtn    = document.getElementById('hb-key-copy');
      const redeemBtn  = document.getElementById('hb-steam-redeem');
      const redeemStatus = document.getElementById('hb-redeem-status');

      document.getElementById('hb-key-count').textContent = '';
      textarea.style.display = 'none';
      copyBtn.disabled = true;
      redeemBtn.disabled = true;

      const failed = await revealSteamKeys(progressEl);

      currentEntries = extractKeys();
      ownedEntries = [];
      updateOwnedBtn();
      steamSession = null;
      buildRedeemRows(currentEntries);
      redeemStatus.textContent = currentEntries.length ? '' : 'No Steam keys to redeem.';
      setCount(currentEntries.length, failed);
      updateTextarea();
      textarea.style.display = '';
      copyBtn.disabled = currentEntries.length === 0;
      mainBtn.disabled = false;

      if (currentEntries.length === 0) return;

      progressEl.innerHTML = `<span class="hb-spinner"></span> Checking Steam login…`;
      getSteamSession().then(session => {
        progressEl.innerHTML = '';
        steamSession = session;
        if (session.loggedIn) {
          redeemBtn.disabled = false;
          redeemStatus.textContent = `Logged in to Steam. ${currentEntries.length} key${currentEntries.length !== 1 ? 's' : ''} ready to redeem.`;
        } else {
          redeemBtn.disabled = true;
          redeemStatus.innerHTML = `Not logged in to Steam. <a href="https://store.steampowered.com/login/" target="_blank" style="color:#1cb0f6;">Log in</a> then re-open this panel.`;
        }
      });
    });

    document.getElementById('hb-include-names').addEventListener('change', updateTextarea);
    document.getElementById('hb-key-close').addEventListener('click', closeModal);

    async function copyText(text, btn) {
      let copied = true;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const tmp = document.createElement('textarea');
        tmp.value = text;
        modal.appendChild(tmp);
        tmp.select();
        copied = document.execCommand('copy');
        tmp.remove();
      }
      const label = btn.dataset.label || (btn.dataset.label = btn.textContent);
      btn.textContent = copied ? '✓ Copied!' : 'Copy failed';
      btn.classList.toggle('success', copied);
      setTimeout(() => {
        btn.textContent = label;
        delete btn.dataset.label;
        btn.classList.remove('success');
      }, 2000);
    }

    document.getElementById('hb-key-copy').addEventListener('click', e => {
      copyText(document.getElementById('hb-key-textarea').value, e.currentTarget);
    });

    document.getElementById('hb-copy-owned').addEventListener('click', e => {
      copyText(buildText(ownedEntries, true), e.currentTarget);
    });

    document.getElementById('hb-steam-redeem').addEventListener('click', async () => {
      if (redeemRunning || !steamSession?.loggedIn || currentEntries.length === 0) return;
      redeemRunning = true;

      const redeemBtn    = document.getElementById('hb-steam-redeem');
      const redeemStatus = document.getElementById('hb-redeem-status');
      redeemBtn.disabled = true;
      mainBtn.disabled = true;

      const total = currentEntries.length;
      let done = 0, activated = 0, owned = 0, errors = 0;

      for (const entry of currentEntries) {
        redeemStatus.innerHTML = `<span class="hb-spinner" style="display:inline-block;width:10px;height:10px;border:2px solid #f0a500;border-top-color:transparent;border-radius:50%;animation:hb-spin 0.7s linear infinite;vertical-align:middle;margin-right:6px;"></span>Redeeming ${done + 1} of ${total}: ${escapeHtml(entry.title)}…`;

        const result = await redeemKey(entry.key, steamSession.sessionid);

        if (result === 'ok')    { activated++; updateRedeemRow(entry.key, 'ok'); }
        else if (result === 'owned') { owned++; ownedEntries.push(entry); updateRedeemRow(entry.key, 'owned'); }
        else { errors++; updateRedeemRow(entry.key, 'error', result.replace('error:', '')); }

        done++;
        if (done < total) await sleep(800);
      }

      redeemStatus.textContent = `Done! Activated: ${activated} | Already owned: ${owned} | Errors: ${errors}`;
      updateOwnedBtn();
      redeemRunning = false;
      mainBtn.disabled = false;
    });
  }

  // ─── Init ─────────────────────────────────────────────────────────────────
  const mainBtn = document.getElementById('hb-key-btn');
  buildLibraryModal();

  // Choice games are now claimed automatically; their keys live on the library page
  mainBtn.addEventListener('click', () => {
    if (!isMembershipPage()) return;
    const link = document.querySelector('main a[href*="/home/library/"]');
    location.href = link ? link.href : '/home/library';
  });

  let lastPath = null;
  function updateForPage() {
    // Re-attach our elements if the site's framework re-rendered the page and dropped them
    if (!style.isConnected) document.head.appendChild(style);
    [overlay, modal, wrapper].forEach(el => { if (!el.isConnected) document.body.appendChild(el); });

    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      closeModal();
    }
    wrapper.style.display = isLibraryPage() || isMembershipPage() ? '' : 'none';
    const label = isMembershipPage() ? '📋 Go to Keys' : '📋 Extract Keys';
    if (mainBtn.textContent !== label) mainBtn.textContent = label;
  }
  updateForPage();
  setInterval(updateForPage, 500);

})();
