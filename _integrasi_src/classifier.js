// classifier.js — klasifikasi kategori keluhan (TF-IDF + Logistic Regression multinomial).
// Murni JavaScript tanpa dependensi. Model dibaca dari model.json (hasil notebook Colab, bagian 10).
// Jangan ubah logika praproses/hitungan tanpa melatih ulang dan menjalankan parity_test.mjs.

/** Praproses: huruf kecil, ganti karakter selain a-z/0-9/spasi dengan spasi, rapikan spasi. */
export function preprocess(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Buat classifier dari objek model (isi model.json). */
export function createClassifier(model) {
  const labels = model.labels;
  const idf = model.tfidf.idf;
  const coef = model.classifier.coef;
  const intercept = model.classifier.intercept;
  // Map (bukan objek biasa) agar kata seperti "constructor" atau "__proto__" aman.
  const vocab = new Map(Object.entries(model.tfidf.vocabulary));

  function predictProba(text) {
    const toks = preprocess(text).match(/\b\w\w+\b/g) ?? [];
    const terms = toks.slice();
    for (let i = 0; i < toks.length - 1; i++) terms.push(toks[i] + " " + toks[i + 1]);

    const counts = new Map();
    for (const t of terms) {
      const j = vocab.get(t);
      if (j !== undefined) counts.set(j, (counts.get(j) ?? 0) + 1);
    }

    const weights = new Map();
    let sq = 0;
    for (const [j, c] of counts) {
      const w = (1 + Math.log(c)) * idf[j];
      weights.set(j, w);
      sq += w * w;
    }
    const norm = Math.sqrt(sq) || 1;

    const scores = labels.map((_, k) => {
      let s = intercept[k];
      for (const [j, w] of weights) s += (coef[k][j] * w) / norm;
      return s;
    });
    const mx = Math.max(...scores);
    const ex = scores.map((s) => Math.exp(s - mx));
    const z = ex.reduce((a, b) => a + b, 0);
    return ex.map((e) => e / z);
  }

  /** Dua label teratas (urutan saja; probabilitas sengaja tidak ditampilkan ke pengguna). */
  function suggestTop2(text) {
    const p = predictProba(text);
    const order = p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    return [labels[order[0][1]], labels[order[1][1]]];
  }

  return { modelVersion: model.model_version, labels, predictProba, suggestTop2 };
}
