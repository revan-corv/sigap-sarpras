export function preprocess(text: string): string;

export interface ClassifierModel {
  model_version: string;
  labels: string[];
  tfidf: { vocabulary: Record<string, number>; idf: number[] };
  classifier: { coef: number[][]; intercept: number[] };
  [key: string]: unknown;
}

export interface Classifier {
  modelVersion: string;
  labels: string[];
  predictProba(text: string): number[];
  suggestTop2(text: string): [string, string];
}

export function createClassifier(model: ClassifierModel): Classifier;
