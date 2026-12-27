// ==UserScript==
// @name        Nhentai Auto-Auth
// @namespace   https://github.com/xCymylx/
// @match       https://nhentai.net/*
// @run-at       document-end
// @grant       none
// @version     1.0
// @author      Cymyl
// @description 12/23/2026, 6:54:41 PM
// @updateURL    https://raw.githubusercontent.com/xCymylx/userscripts/main/nh-auth.user.js
// @downloadURL  https://raw.githubusercontent.com/xCymylx/userscripts/main/nh-auth.user.js
//
// @license MIT
// ==/UserScript==

(function () {
  'use strict';

  // Your date of birth
  const DOB = { month: '01', day: '01', year: '2000' };

  const RETRY_MS = 150;
  const GIVE_UP_MS = 15000;

  if (!/^\d+$/.test(DOB.month + DOB.day + DOB.year)) {
    console.warn('[age gate] Set DOB at the top of the userscript.');
    return;
  }

  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype, 'value'
  ).set;

  function fill(form, id, value) {
    const input = form.querySelector(id);
    if (!input) return false;
    setValue.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  let done = false;

  // Runs after the site's own handler. If the site didn't handle the submit,
  // its JS isn't ready yet, so block the native page reload and retry.
  function onSubmit(e) {
    if (!e.target.matches('form.age-card')) return;
    if (e.defaultPrevented) done = true;
    else e.preventDefault();
  }
  window.addEventListener('submit', onSubmit);

  const started = Date.now();
  const timer = setInterval(() => {
    if (done || Date.now() - started > GIVE_UP_MS) {
      clearInterval(timer);
      window.removeEventListener('submit', onSubmit);
      return;
    }

    const form = document.querySelector('form.age-card');
    if (!form) return;

    const filled =
      fill(form, '#age-month', DOB.month) &&
      fill(form, '#age-day', DOB.day) &&
      fill(form, '#age-year', DOB.year);

    if (filled) form.requestSubmit();
  }, RETRY_MS);
})();
