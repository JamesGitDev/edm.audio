import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../site/sw.js', import.meta.url), 'utf8');
const origin = 'https://edm.audio';
const cachePrefix = 'edm-electronicdancemusic-public-shell-website-';
const homepage = (revision, bundle) =>
  '<html data-edm-release="' + revision + '"><script src="' + bundle + '"></script></html>';
const firstBundle = 'assets/app.first.js';
const secondBundle = 'assets/app.second.js';
const first = homepage('first', firstBundle);
const second = homepage('second', secondBundle);

function fixture() {
  const entries = new Map();
  let network;
  const urlOf = request => new URL(request.url ?? request, origin).href;
  const cacheStorage = {
    async open(name) {
      if (!entries.has(name)) entries.set(name, new Map());
      const files = entries.get(name);
      return {
        async addAll(paths) {
          const responses = await Promise.all(paths.map(async path => [path, await network(path)]));
          for (const [path, response] of responses) {
            assert(response.ok);
            files.set(urlOf(path), response.clone());
          }
        },
        async match(path) { return files.get(urlOf(path))?.clone(); },
        async put(path, response) { files.set(urlOf(path), response.clone()); },
      };
    },
    async match(path, {cacheName} = {}) {
      for (const [name, files] of entries) {
        if (cacheName && name !== cacheName) continue;
        const response = files.get(urlOf(path));
        if (response) return response.clone();
      }
    },
  };
  function load(revision, bundle) {
    const listeners = {};
    runInNewContext(source.replace('__SITE_STATIC_SHELL__','["./manifest.webmanifest"]').replaceAll('__SITE_REVISION__', revision).replaceAll('assets/site-app.js', bundle), {
      self: {location: {origin}, addEventListener: (name, handler) => { listeners[name] = handler; }},
      caches: cacheStorage,
      fetch: (request, options) => network(request, options),
      URL,
      Request:class extends Request {
        constructor(path,options){super(new URL(path,origin),options);}
      },
    });
    return {
      async install() {
        let pending;
        listeners.install({waitUntil: promise => { pending = promise; }});
        return pending;
      },
      async request(path, mode = 'navigate') {
        let response;
        const pending = [];
        listeners.fetch({
          request: {url: origin + path, method: 'GET', mode},
          respondWith: promise => { response = promise; },
          waitUntil: promise => pending.push(promise),
        });
        const result = await response;
        await Promise.all(pending);
        return result;
      },
    };
  }
  return {
    load, entries,
    servePage: body => { network = async () => new Response(body); },
    serve: handler => { network = handler; },
    goOffline: () => { network = async () => { throw new Error('Offline'); }; },
  };
}

test('the active worker retains its page and bundle while the newer worker waits', async () => {
  const env = fixture();
  const bundleBody = "window.release = 'first';";
  env.serve(async path => new Response(path.url === origin + '/' + firstBundle ? bundleBody : first));
  const active = env.load('first', firstBundle);
  await active.install();

  env.servePage(second);
  assert.equal(await (await active.request('/')).text(), second);
  assert.equal(await active.request('/index.html', 'cors'), undefined);
  await env.load('second', secondBundle).install();

  env.goOffline();
  assert.equal(await (await active.request('/')).text(), first);
  assert.equal(await (await active.request('/index.html')).text(), first);
  assert.equal(await (await active.request('/' + firstBundle, 'cors')).text(), bundleBody);
  assert.equal(await active.request('/' + secondBundle, 'cors'), undefined);
});

test('a failed replacement bundle precache leaves the active shell intact', async () => {
  const env = fixture();
  env.servePage(first);
  const active = env.load('first', firstBundle);
  await active.install();
  env.serve(async path => {
    if (path.url === origin + '/' + secondBundle) throw new Error('Interrupted bundle fetch');
    return new Response(second);
  });
  assert.equal(await (await active.request('/')).text(), second);
  await assert.rejects(env.load('second', secondBundle).install(), /Interrupted bundle fetch/);
  assert.equal(env.entries.get(cachePrefix + 'second').has(origin + '/index.html'), false);
  env.goOffline();
  assert.equal(await (await active.request('/')).text(), first);
});

test('install rejects a homepage from a different release before modifying its cache', async () => {
  const env = fixture();
  env.servePage(second);
  await assert.rejects(env.load('first', firstBundle).install(), /does not match/);
  assert.equal(env.entries.size, 0);
});

test('offline lookup selects the worker’s own cache even when another version is found first', async () => {
  const env = fixture();
  env.servePage(second);
  await env.load('second', secondBundle).install();
  env.servePage(first);
  const active = env.load('first', firstBundle);
  await active.install();
  env.goOffline();
  assert.equal(await (await active.request('/')).text(), first);
});

test('a server error uses the matching offline shell',async()=>{
  const env=fixture();
  const body=homepage('first','assets/app.first.js');
  env.serve(async()=>new Response(body));
  const active=env.load('first','assets/app.first.js');
  await active.install();
  env.serve(async()=>new Response('Origin unavailable',{status:503}));
  assert.equal(await (await active.request('/')).text(),body);
});
