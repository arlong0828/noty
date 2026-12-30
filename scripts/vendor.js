// Serve the word segmenter from our own origin.
import { cpSync } from 'node:fs';
for (const file of ['jieba_rs_wasm.js', 'jieba_rs_wasm_bg.wasm']) {
  cpSync(`node_modules/jieba-wasm/pkg/web/${file}`, `public/vendor/jieba/${file}`);
}
