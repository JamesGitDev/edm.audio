import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {cp, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const exec = promisify(execFile);
const project = fileURLToPath(new URL('../',import.meta.url));

test('a manifest-only change replaces the worker revision without changing the JavaScript bundle',async context=>{
  const fixture = await mkdtemp(join(project,'.site-build-manifest-test-'));
  context.after(()=>rm(fixture,{recursive:true,force:true}));
  await mkdir(join(fixture,'scripts'));
  await Promise.all([
    cp(join(project,'site'),join(fixture,'site'),{recursive:true}),
    cp(join(project,'scripts/build.mjs'),join(fixture,'scripts/build.mjs')),
  ]);

  async function build(){
    await exec(process.execPath,[join(fixture,'scripts/build.mjs')]);
    const [html,worker] = await Promise.all(
      ['index.html','sw.js'].map(file=>readFile(join(fixture,'dist',file),'utf8')),
    );
    return {
      revision:html.match(/data-edm-release="([a-f0-9]{12})"/)[1],
      bundle:html.match(/assets\/app\.[a-f0-9]{12}\.js/)[0],
      worker,
    };
  }

  const original = await build();
  assert.deepEqual(await build(),original);
  const asset = join(fixture,'site/assets/mark.svg');
  const originalMark = await readFile(asset);
  await writeFile(asset,Buffer.concat([originalMark,Buffer.from('\n<!-- test update -->')]));
  const updatedMark = await build();
  assert.notEqual(updatedMark.revision,original.revision);
  assert.equal(updatedMark.bundle,original.bundle);
  await writeFile(asset,originalMark);
  const path = join(fixture,'site/manifest.webmanifest');
  const manifest = JSON.parse(await readFile(path,'utf8'));
  manifest.start_url = './?manifest-update=2';
  await writeFile(path,JSON.stringify(manifest,null,2)+'\n');

  const updated = await build();
  assert.notEqual(updated.revision,original.revision);
  assert.notEqual(updated.worker,original.worker);
  assert(updated.worker.includes(updated.revision));
  assert.equal(updated.bundle,original.bundle);
  const builtBundle = await readFile(join(fixture,'dist',updated.bundle));
  assert(builtBundle.length > 0);
  assert(updated.worker.includes('"./'+updated.bundle+'"'));
  assert.equal(JSON.parse(await readFile(join(fixture,'dist/manifest.webmanifest'),'utf8')).start_url,manifest.start_url);

  const css = join(fixture,'site/styles.css');
  await writeFile(css,(await readFile(css,'utf8'))+'\n:root{--test-release-revision:2}');
  const updatedCss = await build();
  assert.notEqual(updatedCss.revision,updated.revision);
  assert.equal(updatedCss.bundle,updated.bundle);
});
