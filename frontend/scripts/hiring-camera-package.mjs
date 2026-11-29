import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// These are the released files AFTER Hiring's existing landmark and blade-guide
// packaging steps. Stop for review if an upstream engine release changes them.
const base = Object.freeze({
  'app.js': '42bb1f74769f871c3095f07d534f955b9a5a1bed8aef9c2dd6201f1940d4c434',
  'index.html': '0d757d4af3288e6974472f7be2fdaee3a56fab7e59c5f639aeec532907aad717',
  'yolo_worker.js': 'a5caa08c3f19250dacF8408a68ca92f4a4666f142e539e1cd2aea2a515342f5f'.toLowerCase(),
});
const assets = new URL('../assessment-preview/', import.meta.url);
const text = async file => (await readFile(file, 'utf8')).replaceAll('\r\n', '\n');

function replace(source, oldText, newText, expected = 1) {
  if (source.split(oldText).length !== expected + 1) {
    throw new Error('Hiring camera integration point changed: ' + oldText);
  }
  return source.replaceAll(oldText, newText);
}

function enableCamera(app) {
  let next = "import {installHiringCamera} from './hiring-camera.mjs';\nlet hiringCamera;\n" + app;
  next = replace(next, "  document.body.classList.add('hiring-experience');",
    "  document.body.classList.add('hiring-experience');\n  hiringCamera = installHiringCamera(state.hiring.returnUrl);");
  next = replace(next, "  const wantBoard =", [
    '  if (hiringCamera && !await hiringCamera.waitForBegin()) {',
    '    await stopLive(false);',
    '    return;',
    '  }',
    '  const wantBoard =',
  ].join('\n'));
  next = replace(next, '  state.strokeAmps.length = 0;',
    '  state.strokeAmps.length = 0;\n  hiringCamera?.updateStrokeTimeline(state.strokeTimes, state.strokeAmps);', 2);
  next = replace(next, '  state.lastStrokeAt = performance.now();',
    '  state.lastStrokeAt = performance.now();\n  hiringCamera?.updateStrokeTimeline(state.strokeTimes, state.strokeAmps);');
  next = replace(next, "  $('status-line').textContent =",
    "  hiringCamera?.updateTracking(Boolean(knifeLm), yolo);\n  $('status-line').textContent =");
  next = replace(next, 'if (state.knifeWorker) drawKnifeBadge(wx, wy, ix, iy);',
    'if (state.knifeWorker && !hiringCamera) drawKnifeBadge(wx, wy, ix, iy);');
  next = replace(next, 'ctx.fillText(labels[i], x, y + 4);', [
    'if (hiringCamera) {',
    '      // The board canvas is mirrored with the sensor; its labels should read upright.',
    '      ctx.save(); ctx.translate(x, y + 4); ctx.scale(-1, 1);',
    '      ctx.fillText(labels[i], 0, 0); ctx.restore();',
    '    } else ctx.fillText(labels[i], x, y + 4);',
  ].join('\n'));
  return replace(next, ": 'This browser saved camera footage without the analysis overlay.",
    ": state.hiring ? 'Your camera recording is ready. Measurements are listed separately.' : 'This browser saved camera footage without the analysis overlay.");
}

export async function packageHiringCamera(dest) {
  const target = join(dest, 'landing', 'assessment');
  const inputs = {};
  for (const [name, hash] of Object.entries(base)) {
    const data = await readFile(join(target, name));
    if (createHash('sha256').update(data).digest('hex') !== hash) {
      throw new Error('Review the updated Hiring camera base: ' + name);
    }
    inputs[name] = data.toString('utf8');
  }
  const template = await text(new URL('hiring-camera-template.html', assets));
  const output = {
    'app.js': enableCamera(inputs['app.js']),
    'index.html': replace(inputs['index.html'], '</body>', template + '\n</body>'),
    // ORT resolves relative paths against its module, which already lives in ort/.
    // Resolve from this worker to load the existing runtime once at its real URL.
    'yolo_worker.js': replace(inputs['yolo_worker.js'], "ort.env.wasm.wasmPaths = './ort/';",
      "ort.env.wasm.wasmPaths = new URL('./ort/', import.meta.url).href;"),
    'hiring-camera.mjs': await text(new URL('hiring-camera.mjs', assets)),
    'hiring-camera.css': await text(new URL('hiring-camera.css', assets)),
  };
  await Promise.all(Object.entries(output).map(([name, content]) => writeFile(join(target, name), content)));
}
