const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');

async function build() {
  const outDir = path.resolve(__dirname, '../../backend/app/static/vendor');
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  console.log('Building Tiptap bundle...');
  await esbuild.build({
    entryPoints: [path.resolve(__dirname, 'src/index.js')],
    bundle: true,
    minify: true,
    sourcemap: true,
    format: 'iife',
    globalName: 'TiptapBundle',
    outfile: path.join(outDir, 'tiptap.bundle.js'),
    target: ['es2020'],
  });
  console.log('Tiptap bundle created at backend/app/static/vendor/tiptap.bundle.js');
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
