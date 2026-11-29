// The pinned Hiring engine owns capture, scoring and submission. This module
// renders its existing events and camera controls for an employer-linked session.
const byId = id => document.getElementById(id);

export function installHiringCamera(verifiedReturnUrl) {
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = new URL('./hiring-camera.css', import.meta.url).href;
  document.head.append(sheet);
  const live = byId('screen-live');
  const chrome = byId('hiring-camera-chrome').content;
  const wrap = live.querySelector('.video-wrap');
  const hud = live.querySelector('.live-hud-stack');
  const dock = document.createElement('div');
  dock.id = 'practice-command-area';
  live.dataset.mode = 'test';
  live.dataset.phase = 'opening';
  live.dataset.framing = 'fill';
  wrap.append(dock);

  // Reuse the Practice markup and plots. Move the actual Hiring HUD nodes so the
  // existing engine continues to write into the same fields exactly once.
  const meter = chrome.querySelector('#assessment-readings');
  hud.prepend(meter);
  byId('meter-chop-count').append(byId('hud-chops').parentElement);
  for (const id of ['hud-motion','hud-choplike']) byId('practice-other-metrics').append(byId(id).parentElement);
  byId('practice-other-metrics').append(byId('cut-type'), byId('coach-banner'), byId('blade-preview-status'));
  meter.hidden = false;
  const header = chrome.querySelector('#practice-frame-header');
  const fit = chrome.querySelector('#assessment-fit');
  fit.hidden = false;
  wrap.prepend(header);
  header.append(byId('sess-time'));
  const ready = chrome.querySelector('#practice-ready');
  dock.append(ready);
  byId('practice-ready-hint').textContent = 'Frame your hands and board';
  const controls = live.querySelector('.ctrl-bar');
  dock.append(controls);
  controls.append(fit);
  for (const glyph of chrome.querySelectorAll('svg[data-control]')) {
    byId(glyph.dataset.control).append(glyph);
  }
  const stop = byId('btn-stop');
  const back = document.createElement('button');
  back.type = 'button';
  back.id = 'assessment-back';
  back.className = 'ctrl-btn';
  back.title = 'Return to setup';
  back.setAttribute('aria-label',back.title);
  back.append(stop.querySelector('svg').cloneNode(true));
  controls.prepend(back);
  stop.querySelector('span').textContent = 'Stop & review';
  stop.setAttribute('aria-label','Stop recording and review');
  byId('btn-reset').setAttribute('aria-label','Reset counters');
  const setControlNames = () => {
    const side = byId('ctrl-hand').textContent;
    byId('btn-swap-hand').dataset.side = side;
    byId('btn-swap-hand').setAttribute('aria-label','Switch knife hand, currently '+(side==='L'?'left':'right'));
    byId('btn-flip-cam').setAttribute('aria-label','Switch camera, current view '+byId('ctrl-cam').textContent.toLowerCase());
  };
  for (const id of ['ctrl-hand','ctrl-cam']) new MutationObserver(setControlNames).observe(byId(id),{childList:true,subtree:true});
  setControlNames();
  fit.setAttribute('aria-label','Fit full camera frame');
  fit.addEventListener('click',()=>{
    const fitted = live.dataset.framing !== 'fit';
    live.dataset.framing = fitted ? 'fit':'fill';
    fit.setAttribute('aria-pressed',String(fitted));
  });

  const opening = document.createElement('p');
  opening.id = 'camera-opening';
  opening.setAttribute('role','status');
  opening.textContent = 'Opening the camera…';
  wrap.append(opening);
  byId('btn-start').addEventListener('click', () => { live.dataset.phase = 'opening'; }, {capture:true});
  const change = () => {
    if (live.hidden) return;
    if (!byId('board-controls').hidden) live.dataset.phase = 'board';
    else if (!byId('countdown-overlay').hidden) live.dataset.phase = 'countdown';
    else if (ready.hidden && live.dataset.phase !== 'opening') live.dataset.phase = 'capture';
  };
  for (const id of ['board-controls','countdown-overlay']) new MutationObserver(change).observe(byId(id),{attributes:true,attributeFilter:['hidden']});
  byId('video').addEventListener('loadedmetadata',()=>{
    const {videoWidth:w,videoHeight:h} = byId('video');
    if (w&&h) live.style.setProperty('--frame-ratio', String(w/h));
  });
  let lastYolo;
  let lastHand;
  const tracking = byId('meter-tracking');
  const bladeReading = document.createElement('p');
  bladeReading.id = 'assessment-blade-reading';
  bladeReading.textContent = 'Knife detector starting';
  byId('practice-other-metrics').append(bladeReading);
  function updateTracking(hand, yolo) {
    if (lastHand === hand && lastYolo === yolo) return;
    lastHand = hand;
    lastYolo = yolo;
    if (tracking.hasAttribute('data-hand') !== Boolean(hand)) tracking.toggleAttribute('data-hand', Boolean(hand));
    const blade = yolo.startsWith('knife ');
    if (tracking.hasAttribute('data-blade') !== blade) tracking.toggleAttribute('data-blade', blade);
    const seen = yolo.match(/^knife (\d+%)/);
    const description = seen ? 'Knife detected · '+seen[1]+' confidence' :
      yolo === 'failed' ? 'Knife detector unavailable' : yolo === 'loading' ? 'Knife detector starting' : 'Knife not detected';
    if (bladeReading.textContent !== description) bladeReading.textContent = description;
  }
  byId('recording-card').querySelector('p.recording-details:not([id])').remove();
  byId('recording-card').append(byId('hiring-submit-panel'));
  for (const link of document.querySelectorAll('.wordmark')) {
    link.href = verifiedReturnUrl;
    link.setAttribute('aria-label', 'Return to your application');
  }
  function waitForBegin() {
    meter.open = false;
    updateTracking(false, 'loading');
    live.dataset.phase = 'ready';
    ready.hidden = false;
    const begin = byId('assessment-begin');
    begin.focus({preventScroll:true});
    return new Promise(resolve => {
      const events = new AbortController();
      function choose(start) {
        events.abort();
        ready.hidden = true;
        live.dataset.phase = start ? 'countdown' : 'opening';
        resolve(start);
      }
      back.addEventListener('click',()=>choose(false),{signal:events.signal});
      begin.addEventListener('click',()=>choose(true),{signal:events.signal});
    });
  }
  return {waitForBegin, updateTracking, updateStrokeTimeline};
}

function updateStrokeTimeline(times, amplitudes) {
  const latest = times.at(-1);
  let marks = '';
  for (let i = times.length - 1; i >= 0 && latest - times[i] <= 6; i--) {
    const x = 2 + 52 * (1 - (latest - times[i]) / 6);
    marks += 'M' + x.toFixed(2) + ' 4v10 ';
  }
  byId('practice-stroke-marks').setAttribute('d', marks.trim());
  byId('meter-timing-note').textContent = marks
    ? 'Chop timing · each mark is one stroke in the six seconds ending at the latest chop.'
    : 'Chop timing · waiting for your first stroke.';
  // Intervals join consecutive detections. Never bridge an invalid time.
  const recentTimes = times.slice(-9);
  const intervals = recentTimes.slice(1).map((time, i) => time - recentTimes[i]);
  drawStrokeSeries('interval', intervals);
  drawStrokeSeries('travel', amplitudes.slice(-8));
}

// Eight fixed horizontal slots put the latest event at the right. Each
// vertical scale starts at zero, with units and exact values in the label.
function drawStrokeSeries(metric, samples, svg = byId('meter-' + metric + '-chart'), valueEl = byId('meter-' + metric + '-value')) {
  const isInterval = metric === 'interval';
  const readings = samples.filter(value => Number.isFinite(value) && value > 0);
  const maximum = Math.max(1, ...readings);
  let line = '';
  let dots = '';
  let nextIsStart = true;
  samples.forEach((value, index) => {
    if (!Number.isFinite(value) || value <= 0) {
      nextIsStart = true;
      return;
    }
    const x = 5 + (8 - samples.length + index) * 23.5;
    const y = (20 - value / maximum * 17).toFixed(2);
    if (isInterval) {
      line += (nextIsStart ? 'M' : 'L') + x + ' ' + y;
      // A single observation must still be visible before a line can form.
      dots += 'M' + (x - 0.6) + ' ' + y + 'h1.2';
      nextIsStart = false;
    } else {
      line += 'M' + x + ' 20V' + y;
    }
  });
  svg.querySelector('[data-series]').setAttribute('d', line + dots);
  const unit = isInterval ? ' s' : ' px';
  const formatted = readings.map(value => value.toFixed(isInterval ? 1 : 0));
  valueEl.textContent = formatted.length ? formatted.at(-1) + unit : '—';
  const label = isInterval ? 'Stroke intervals in seconds' : 'Wrist travel in image pixels';
  svg.setAttribute('aria-label', formatted.length ? label + ', oldest to newest: ' + formatted.join(', ') :
    (isInterval ? 'Waiting for two strokes' : 'Waiting for a stroke'));
}
