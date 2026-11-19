// Uji paritas: hasil JavaScript harus sama dengan hasil Python/sklearn di Colab.
// Jalankan dari root proyek:  node _integrasi_src/parity_test.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClassifier } from "./classifier.js";

const dir = dirname(fileURLToPath(import.meta.url));
const model = JSON.parse(readFileSync(join(dir, "model.json"), "utf-8"));
const { vectors, model_version } = JSON.parse(readFileSync(join(dir, "test_vectors.json"), "utf-8"));

if (model_version !== model.model_version) {
  console.error(`GAGAL: versi model (${model.model_version}) != versi vektor uji (${model_version})`);
  process.exit(1);
}

const clf = createClassifier(model);
let labelBeda = 0, maxSelisih = 0;

for (const v of vectors) {
  const p = clf.predictProba(v.text);
  clf.labels.forEach((lab, k) => {
    maxSelisih = Math.max(maxSelisih, Math.abs(p[k] - v.proba[lab]));
  });
  const top2 = clf.suggestTop2(v.text);
  if (top2[0] !== v.top2[0] || top2[1] !== v.top2[1]) {
    labelBeda++;
    console.log("Beda:", JSON.stringify(v.text), "| JS:", top2, "| Python:", v.top2);
  }
}

console.log(`Vektor uji        : ${vectors.length}`);
console.log(`Label (top-2) beda: ${labelBeda}`);
console.log(`Selisih prob maks : ${maxSelisih.toExponential(2)}`);
const lulus = labelBeda === 0 && maxSelisih < 1e-4;
console.log(lulus ? "LULUS" : "GAGAL");
process.exit(lulus ? 0 : 1);
