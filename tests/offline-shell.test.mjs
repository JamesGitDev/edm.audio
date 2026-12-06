import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../site/sw.js',import.meta.url),'utf8');
const origin = 'https://edm.audio';
const cachePrefix = 'edm-electronicdancemusic-public-shell-website-';
const homepage = (revision,bundle) =>
  '<html data-edm-release="'+revision+'"><script src="'+bundle+'"></script></html>';

function fixture(){
  const entries = new Map();
  const cacheStorage = {
    async open(name){
      if(!entries.has(name)) entries.set(name,new Map());
      const files = entries.get(name);
      return {
        async addAll(paths){
          const responses = await Promise.all(paths.map(async path=>[path,await network(path)]));
          for(const [path,response] of responses){
            assert(response.ok);
            files.set(path.url??path,response);
          }
        },
        async put(path,response){files.set(path,response.clone());},
      };
    },
    async match(path,{cacheName}={}){
      for(const [name,files] of entries){
        if(!cacheName||name===cacheName){
          const response=files.get(path);
          if(response) return response.clone();
        }
      }
    },
  };
  let network;
  function load(revision,bundle){
    const listeners = {};
    runInNewContext(source.replace('__SITE_STATIC_SHELL__','["./manifest.webmanifest"]').replaceAll('__SITE_REVISION__',revision).replaceAll('assets/site-app.js',bundle),{
      self:{location:{origin},addEventListener:(name,handler)=>{listeners[name]=handler;}},
      caches:cacheStorage,
      fetch:(request,options)=>network(request,options),
      URL,
      Request:class extends Request {
        constructor(path,options){super(new URL(path,origin),options);}
      },
    });
    return {
      async install(){
        let pending;
        listeners.install({waitUntil:promise=>{pending=promise;}});
        return pending;
      },
      async request(path,mode='navigate'){
        let response;
        const pending=[];
        listeners.fetch({
          request:{url:origin+path,method:'GET',mode},
          respondWith:promise=>{response=promise;},
          waitUntil:promise=>pending.push(promise),
        });
        const result=await response;
        await Promise.all(pending);
        return result;
      },
    };
  }
  return {load,entries,serve:handler=>{network=handler;}};
}

test('a newer online homepage never overwrites the active worker’s offline page',async()=>{
  const env = fixture();
  const firstBundle = 'assets/app.first.js';
  const secondBundle = 'assets/app.second.js';
  const first = homepage('first',firstBundle);
  const second = homepage('second',secondBundle);
  env.serve(async path=>new Response(path==='./index.html'?first:path));
  const active = env.load('first',firstBundle);
  await active.install();

  env.serve(async path=>{
    if(path.url===origin+'/'+secondBundle) throw new Error('Interrupted bundle fetch');
    return new Response(second);
  });
  assert.equal(await (await active.request('/')).text(),second);
  await assert.rejects(env.load('second',secondBundle).install(),/Interrupted bundle fetch/);
  assert.equal(env.entries.get(cachePrefix+'second').has('./index.html'),false);
  assert.equal(await active.request('/index.html','cors'),undefined);

  env.serve(async()=>{throw new Error('Offline');});
  assert.equal(await (await active.request('/')).text(),first);
  assert.equal(await (await active.request('/index.html')).text(),first);
  assert(env.entries.get(cachePrefix+'first').has(origin+'/'+firstBundle));
});

test('install rejects a homepage from a different release',async()=>{
  const env = fixture();
  env.serve(async()=>new Response(homepage('second','assets/app.second.js')));
  await assert.rejects(env.load('first','assets/app.first.js').install(),/does not match/);
  assert.equal(env.entries.size,0);
});

test('the worker only uses its own offline homepage even when another version is cached',async()=>{
  const env = fixture();
  const first=homepage('first','assets/app.first.js');
  env.serve(async()=>new Response(homepage('second','assets/app.second.js')));
  await env.load('second','assets/app.second.js').install();
  env.serve(async()=>new Response(first));
  const active=env.load('first','assets/app.first.js');
  await active.install();
  env.serve(async()=>{throw new Error('Offline');});
  assert.equal(await (await active.request('/')).text(),first);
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
