/* Ember Labs event tracking for the Power Plant Generation Dashboard (elektrikverileri.com).
 *
 * Labs fork only (ember-labs-org/santralveri). Uses Umami (cookieless, no personal data),
 * loaded in index.html. This file only watches the page and reports the events below; it
 * doesn't touch Bahadır's code. If Umami is blocked or missing, the tool works as normal.
 *
 * Every event carries tool: 'power-plant-generation' and the page language (tr / en).
 * Event names follow the draft Labs vocabulary where one fits.
 *
 * Events
 *   plant_selected     {plant}                    a plant added to the selection
 *   plant_removed      {plant}                    a plant removed (the ✕ on its chip)
 *   quick_range        {range}                    This year / This month / This week
 *   data_fetched       {plants, plant_count, days} "Fetch data" pressed
 *   fetch_failed       {error}                    the error box appears after a fetch
 *                                                 (e.g. an EPİAŞ timeout)
 *   view_changed       {view}                     Hourly / Daily / Monthly / Table
 *   download_clicked   {what}                     excel or csv
 *   language_changed   {to}                       TR ⇄ EN
 *
 * The page relies on these hooks (keep them if the page changes): #chip .pill b,
 * #chip button[data-id], .quick button[data-r], #fetchBtn, #d1, #d2, #errBox,
 * #viewSeg button[data-v], #dlx, #dlc, #langBtn.
 */
(function () {
    'use strict';

    var TOOL = 'power-plant-generation';

    function lang() { return (document.documentElement.lang || '').slice(0, 2) || undefined; }
    function text(el, max) {
        if (!el) return undefined;
        var t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        return t ? t.slice(0, max || 60) : undefined;
    }
    function track(name, data) {
        try {
            if (!window.umami || typeof window.umami.track !== 'function') return;
            var payload = { tool: TOOL, lang: lang() };
            if (data) Object.keys(data).forEach(function (k) {
                if (data[k] !== undefined && data[k] !== null && data[k] !== '') payload[k] = data[k];
            });
            window.umami.track(name, payload);
        } catch (e) { /* never let tracking break the tool */ }
    }
    window.labsTrack = track;

    // Only count what a visitor actually did (script-made events are marked untrusted).
    // (__labsTrackUntrusted exists only so automated tests can simulate clicks.)
    function byVisitor(e) { return e.isTrusted !== false || window.__labsTrackUntrusted === true; }

    function selectedPlants() {
        // The page hides #chip (without clearing it) when the last plant is removed.
        var chip = document.getElementById('chip');
        if (!chip || chip.style.display === 'none') return [];
        return Array.prototype.map.call(chip.querySelectorAll('.pill'), function (p) {
            var btn = p.querySelector('button[data-id]');
            return { id: btn ? btn.getAttribute('data-id') : text(p), name: text(p.querySelector('b')) };
        });
    }

    // Plant selection: watch the selected-plant chips, so search clicks, the Enter key and
    // any other route are all counted once. Language changes redraw the chips with the
    // same plants, which this ignores.
    var known = {};
    function syncPlants(report) {
        var now = {};
        selectedPlants().forEach(function (p) { now[p.id] = p.name; });
        if (report) {
            Object.keys(now).forEach(function (id) { if (!(id in known)) track('plant_selected', { plant: now[id] }); });
            Object.keys(known).forEach(function (id) { if (!(id in now)) track('plant_removed', { plant: known[id] }); });
        }
        known = now;
    }

    // Errors: report once each time the error box appears after a fetch.
    var errShown = false;
    function syncError() {
        var box = document.getElementById('errBox');
        var shown = !!(box && box.style.display !== 'none' && text(box));
        if (shown && !errShown) {
            var key;
            try { key = state && state.err ? state.err.key : undefined; } catch (e) { key = undefined; }
            track('fetch_failed', { error: key || 'unknown' });
        }
        errShown = shown;
    }

    function start() {
        syncPlants(false);
        var chip = document.getElementById('chip');
        if (chip && window.MutationObserver) {
            new MutationObserver(function () { syncPlants(true); }).observe(chip, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
        }
        var box = document.getElementById('errBox');
        if (box && window.MutationObserver) {
            new MutationObserver(syncError).observe(box, { attributes: true, childList: true, characterData: true, subtree: true });
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();

    document.addEventListener('click', function (e) {
        if (!byVisitor(e)) return;
        var t = e.target;
        if (!t || !t.closest) return;
        var el;

        if ((el = t.closest('.quick button[data-r]'))) return track('quick_range', { range: el.getAttribute('data-r') });
        if ((el = t.closest('#viewSeg button[data-v]'))) return track('view_changed', { view: el.getAttribute('data-v') });
        if (t.closest('#dlx')) return track('download_clicked', { what: 'excel' });
        if (t.closest('#dlc')) return track('download_clicked', { what: 'csv' });
        if (t.closest('#langBtn')) {
            // Report the language switched to, once the page has applied it.
            return setTimeout(function () { track('language_changed', { to: lang() }); }, 0);
        }
        if ((el = t.closest('#fetchBtn')) && !el.disabled) {
            var plants = selectedPlants();
            var d1 = document.getElementById('d1'), d2 = document.getElementById('d2');
            var days;
            if (d1 && d2 && d1.value && d2.value) {
                days = Math.round((new Date(d2.value) - new Date(d1.value)) / 86400000) + 1;
            }
            errShown = false;
            track('data_fetched', {
                plants: plants.map(function (p) { return p.name; }).join(', ').slice(0, 120),
                plant_count: plants.length,
                days: days
            });
        }
    }, true);
})();
