#!/usr/bin/env python3
"""
Meet Gram AI — Multilingual Machine Learning Training & Inference Engine (Python 3.11)
Implements TF-IDF vectorization, Multinomial Naive Bayes with Laplace smoothing,
cross-script Indian language concept normalization, stratified 80/20 validation,
and cosine similarity nearest-case retrieval.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import pickle
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


STOP_WORDS = {
    "the", "a", "an", "and", "or", "is", "am", "are", "was", "were", "be", "been",
    "to", "of", "in", "on", "at", "for", "with", "from", "by", "as", "it", "this",
    "that", "my", "me", "i", "you", "we", "have", "has", "had", "do", "does", "did",
    "aur", "hai", "hain", "ho", "ka", "ki", "ke", "ko", "se", "mein", "par", "bhi",
    "तो", "है", "हैं", "का", "की", "के", "को", "से", "में", "पर", "और", "भी", "यह", "मैं", "मुझे",
}

CONCEPT_ALIASES: List[Tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(bukhar|bukhaar|temperature)\b|बुखार|ज्वर|காய்ச்சல்|జ్వరం", re.I), " __fever__ "),
    (re.compile(r"\b(dard|pain|ache|dukh|dukhna)\b|दर्द|नొప్పులు|வலி", re.I), " __pain__ "),
    (re.compile(r"\b(seena|seene|chhati|chest)\b|सीने|छाती", re.I), " __chest__ "),
    (re.compile(r"\b(saans|breath|breathlessness|breathing|dum)\b|सांस|दम", re.I), " __breath__ "),
    (re.compile(r"\b(pasina|sweat|sweating)\b|पसीना", re.I), " __sweat__ "),
    (re.compile(r"\b(khansi|khasi|cough)\b|खांसी|खाँसी|காசி|কাশির", re.I), " __cough__ "),
    (re.compile(r"\b(gala|gale|throat)\b|गले|गला|தொண்டை", re.I), " __throat__ "),
    (re.compile(r"\b(pet|stomach|abdomen|pait)\b|पेट", re.I), " __stomach__ "),
    (re.compile(r"\b(jalan|burning|acidity|acid|reflux|dakarein|dakar)\b|जलन|एसिडिटी|डकारें", re.I), " __acidity__ "),
    (re.compile(r"\b(sar|sir|head|headache|aadhe)\b|सिर|आधे|डोके", re.I), " __headache__ "),
    (re.compile(r"\b(neend|sleep|neendh)\b|नींद", re.I), " __sleep__ "),
    (re.compile(r"\b(ghabrahat|tension|stress|bechaini|anxious|anxiety|udaasi)\b|घबराहट|तनाव|चिंता", re.I), " __anxiety__ "),
    (re.compile(r"\b(bp|blood\s*pressure)\b|ब्लड\s*प्रेशर", re.I), " __bp__ "),
    (re.compile(r"\b(sugar|glucose|diabetes|insulin)\b|शुगर|इंसुलिन", re.I), " __sugar__ "),
    (re.compile(r"\b(khujli|rash|daane|skin|allergy|chakatte)\b|खुजली|चकत्ते|त्वचा|दाने", re.I), " __skin__ "),
    (re.compile(r"\b(kamar|ghutno|ghutna|joint|knee|back|sujan)\b|कमर|घुटनों|सूजन", re.I), " __joint__ "),
    (re.compile(r"\b(loose\s*motion|diarrhea|dast|ulti|vomiting)\b|दस्त|उल्टी", re.I), " __gastro__ "),
    (re.compile(r"\b(scale|sharding|cache|redis|kafka|websocket|load\s*balancer)\b|स्केल|शार्डिंग|वेबसॉकेट", re.I), " __sysdesign__ "),
    (re.compile(r"\b(binary\s*search|sliding\s*window|linked\s*list|stack|pointer|complexity|o\(n\)|o\(log)\b|बाइनरी|लिंक्ड|कॉम्प्लेक्सिटी", re.I), " __dsa__ "),
    (re.compile(r"\b(idempotency|rate\s*limit|indexing|pooling|saga|microservice|rest\s*api)\b|इडेम्पोटेंसी|इंडेक्सिंग|माइक्रोसर्विसेज", re.I), " __backend__ "),
    (re.compile(r"\b(overfitting|imbalance|leakage|cross\s*validation|regularization|pr-auc|f1)\b|ओवरफिटिंग|लीकेज|रेगुलराइजेशन", re.I), " __ml__ "),
    (re.compile(r"\b(stakeholder|star|deadline|postmortem|manager|mvp|convince)\b|स्टेकहोल्डर|पोस्टमॉर्टम", re.I), " __behavioral__ "),
    (re.compile(r"\b(conflict|disagree|disagreement|rfc|tradeoff\s*matrix|prototype)\b|मतभेद", re.I), " __conflict__ "),
    (re.compile(r"\b(retention|onboarding|funnel|cohort|a/b|rice)\b", re.I), " __product__ "),
    (re.compile(r"\b(react|profiler|virtualization|windowing|re-render|usememo)\b", re.I), " __frontend__ "),
    (re.compile(r"\b(fat\s*loss|belly\s*fat|cardio|weight\s*loss|calorie|stamina)\b|चर्बी|वजन|फैट", re.I), " __fatloss__ "),
    (re.compile(r"\b(muscle|hypertrophy|bench\s*press|deadlift|squat|biceps|shoulder|reps|sets)\b|मसल्स|बायसेप्स|शोल्डर", re.I), " __strength__ "),
    (re.compile(r"\b(home\s*workout|bodyweight|pushup|push-up|no\s*equipment|dumbbell)\b|घर\s*पर|डंबल", re.I), " __homeworkout__ "),
    (re.compile(r"\b(protein|paneer|tofu|diet|whey|vegetarian|breakfast|meal)\b|प्रोटीन|शाकाहारी|भोजन", re.I), " __nutrition__ "),
    (re.compile(r"\b(mobility|posture|stiff|stretch|warm-?up|hamstring|neck|desk)\b|गर्दन|पीठ|वॉर्म", re.I), " __mobility__ "),
    (re.compile(r"\b(injury|sharp\s*pain|knee\s*pain|dizziness|sprain|swelling)\b|चोट|सूजन|चक्कर|तेज़\s*दर्द", re.I), " __injury__ "),
    (re.compile(r"\b(subarray|kadane|two\s*pointer|hashmap|prefix\s*sum)\b|सबएरे|कडाने|एरे", re.I), " __array__ "),
    (re.compile(r"\b(bst|binary\s*tree|inorder|preorder|postorder|lca|traversal)\b|बाइनरी\s*ट्री|इनऑर्डर", re.I), " __tree__ "),
    (re.compile(r"\b(graph|bfs|dfs|dijkstra|topological|dag|cycle|shortest\s*path)\b|ग्राफ|टोपोलॉजिकल", re.I), " __graph__ "),
    (re.compile(r"\b(dp|dynamic\s*programming|knapsack|memoization|tabulation|lcs|fibonacci)\b|डायनामिक|मेमोआइजेशन|नैप्सैक", re.I), " __dp__ "),
    (re.compile(r"\b(backtracking|recursion|n-queens|sudoku|permutation|subset)\b|रिकर्शन|सबसेट", re.I), " __backtrack__ "),
    (re.compile(r"\b(big-?o|merge\s*sort|quick\s*sort|heapsort|amortized|recurrence|master\s*theorem)\b|कॉम्प्लेक्सिटी|मर्ज\s*सॉर्ट", re.I), " __bigo__ "),
    (re.compile(r"\b(python|comprehension|decorator|generator|tuple|dict|flask|pandas)\b|पायथन|डिक्शनरी", re.I), " __python__ "),
    (re.compile(r"\b(java|jvm|oop|encapsulation|polymorphism|interface|abstract|hashmap|multithreading)\b|जावा|कंस्ट्रक्टर", re.I), " __java__ "),
    (re.compile(r"\b(pointer|malloc|calloc|free|stl|vector|heap|stack|segfault|dangling)\b|पॉइंटर|रेफरेंस", re.I), " __cpp__ "),
    (re.compile(r"\b(javascript|typescript|closure|event\s*loop|promise|async|await|useeffect|generics)\b|जावास्क्रिप्ट|टाइपस्क्रिप्ट", re.I), " __jsts__ "),
    (re.compile(r"\b(sql|join|group\s*by|having|where|index|normalization|dense_rank|cte)\b|इंडेक्स|क्वेरी", re.I), " __sql__ "),
    (re.compile(r"\b(goroutine|channel|rust|ownership|borrowing|lifetime|kotlin|swift)\b|रस्ट|गो\s*लैंग्वेज", re.I), " __syslang__ "),
    (re.compile(r"\b(debug|debugging|unit\s*test|git|stack\s*trace|clean\s*code|spaghetti|refactor)\b|डीबग|एरर", re.I), " __debug__ "),
]


def detect_script(text: str) -> str:
    has_devanagari = bool(re.search(r"[\u0900-\u097F]", text))
    has_tamil = bool(re.search(r"[\u0B80-\u0BFF]", text))
    has_telugu = bool(re.search(r"[\u0C00-\u0C7F]", text))
    has_bengali = bool(re.search(r"[\u0980-\u09FF]", text))
    has_gujarati = bool(re.search(r"[\u0A80-\u0AFF]", text))
    has_kannada = bool(re.search(r"[\u0C80-\u0CFF]", text))
    has_malayalam = bool(re.search(r"[\u0D00-\u0D7F]", text))
    has_gurmukhi = bool(re.search(r"[\u0A00-\u0A7F]", text))
    has_odia = bool(re.search(r"[\u0B00-\u0B7F]", text))
    has_urdu = bool(re.search(r"[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]", text))
    has_latin = bool(re.search(r"[a-zA-Z]", text))

    if has_devanagari and has_latin:
        return "Hindi + English (Mixed)"
    if has_devanagari:
        return "Devanagari (Hindi / Marathi / Sanskrit)"
    if has_odia:
        return "Odia"
    if has_tamil:
        return "Tamil"
    if has_telugu:
        return "Telugu"
    if has_urdu:
        return "Urdu"
    if has_bengali:
        return "Bengali"
    if has_gujarati:
        return "Gujarati"
    if has_kannada:
        return "Kannada"
    if has_malayalam:
        return "Malayalam"
    if has_gurmukhi:
        return "Punjabi (Gurmukhi)"
    return "English / Hinglish"


def tokenize_multilingual(text: str) -> List[str]:
    enriched = text.lower()
    for pattern, concept_token in CONCEPT_ALIASES:
        if pattern.search(enriched):
            enriched += concept_token

    cleaned = re.sub(r"[.,!?;:\"'`~@#$%^&*=|\\<>{}\[\]।]+", " ", enriched)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if not cleaned:
        return []

    words = [w for w in cleaned.split(" ") if w and w not in STOP_WORDS]
    tokens = list(words)

    for i in range(len(words) - 1):
        tokens.append(f"{words[i]}+{words[i + 1]}")

    for w in words:
        if not w.startswith("__") and len(w) >= 5:
            for j in range(len(w) - 3):
                tokens.append(f"~{w[j:j + 4]}")

    return tokens


def deterministic_shuffle(items: List[Dict[str, Any]], seed: int = 42) -> List[Dict[str, Any]]:
    copy = list(items)
    s = seed
    for i in range(len(copy) - 1, 0, -1):
        s = (s * 1664525 + 1013904223) & 0xFFFFFFFF
        j = s % (i + 1)
        copy[i], copy[j] = copy[j], copy[i]
    return copy


class MultinomialNBModel:
    """TF-IDF + Multinomial Naive Bayes classifier with Cosine exemplar retrieval (sparse, 10k+ ready)."""

    def __init__(self, samples: List[Dict[str, Any]], domain: str, alpha: float = 0.35):
        self.domain = domain
        self.alpha = alpha
        self.samples = samples
        self.vocab: Dict[str, int] = {}
        self.idf: List[float] = []
        self.class_names: List[str] = []
        self.class_log_priors: List[float] = []
        self.class_default_log_probs: List[float] = []
        self.class_token_log_probs: List[Dict[int, float]] = []
        self.sample_vectors: List[Tuple[Dict[str, Any], float]] = []
        self.inverted_index: Dict[int, List[Tuple[int, float]]] = defaultdict(list)
        self.class_metadata: Dict[str, Dict[str, Any]] = {}
        self._fit()

    def _fit(self) -> None:
        tokenized = [tokenize_multilingual(s["text"]) for s in self.samples]
        raw_df: Counter = Counter()
        for toks in tokenized:
            for tok in set(toks):
                raw_df[tok] += 1

        # For large datasets (10k+ rows), prune singleton character 4-grams to avoid vocab bloat
        prune_char_ngrams = len(self.samples) > 1500
        for tok, count in raw_df.items():
            if prune_char_ngrams and tok.startswith("~") and count < 3:
                continue
            if tok not in self.vocab:
                self.vocab[tok] = len(self.vocab)

        v_size = max(len(self.vocab), 1)
        n_docs = max(len(self.samples), 1)

        df = [0] * v_size
        for tok, idx in self.vocab.items():
            df[idx] = raw_df[tok]

        self.idf = [math.log((n_docs + 1) / (count + 1)) + 1.0 for count in df]

        # Precompute token multipliers once
        token_mult: List[float] = [1.0] * v_size
        for tok, idx in self.vocab.items():
            concept_boost = 2.5 if tok.startswith("__") else (0.55 if tok.startswith("~") else 1.0)
            token_mult[idx] = concept_boost * (1.0 + 0.4 * (self.idf[idx] - 1.0))

        class_indices: Dict[str, int] = {}
        class_doc_counts: List[int] = []
        class_term_counts: List[Dict[int, float]] = []
        class_total_terms: List[float] = []

        for i, sample in enumerate(self.samples):
            label = sample["intentLabel"]
            if label not in class_indices:
                class_indices[label] = len(self.class_names)
                self.class_names.append(label)
                class_doc_counts.append(0)
                class_term_counts.append({})
                class_total_terms.append(0.0)
                self.class_metadata[label] = {"urgencyCounts": Counter(), "guidances": []}

            c_idx = class_indices[label]
            class_doc_counts[c_idx] += 1

            meta = self.class_metadata[label]
            meta["urgencyCounts"][sample["urgencyOrLevel"]] += 1
            if sample.get("guidance") and len(meta["guidances"]) < 10 and sample["guidance"] not in meta["guidances"]:
                meta["guidances"].append(sample["guidance"])

            c_terms = class_term_counts[c_idx]
            total_add = 0.0
            for tok in tokenized[i]:
                t_idx = self.vocab.get(tok)
                if t_idx is None:
                    continue
                weight = token_mult[t_idx]
                c_terms[t_idx] = c_terms.get(t_idx, 0.0) + weight
                total_add += weight
            class_total_terms[c_idx] += total_add

        n_classes = max(len(self.class_names), 1)
        self.class_log_priors = [
            math.log((count + 0.5) / (n_docs + 0.5 * n_classes)) for count in class_doc_counts
        ]
        self.class_default_log_probs = []
        self.class_token_log_probs = []
        for c in range(len(self.class_names)):
            denom = class_total_terms[c] + self.alpha * v_size
            default_lp = math.log(self.alpha / denom)
            self.class_default_log_probs.append(default_lp)
            self.class_token_log_probs.append({
                t_idx: math.log((val + self.alpha) / denom) - default_lp
                for t_idx, val in class_term_counts[c].items()
            })

        # Build sparse TF-IDF norms + inverted index for fast cosine retrieval
        # Skip ultra-common tokens (appearing in >35% of docs) inside the inverted index only
        max_inv_df = max(50, int(n_docs * 0.35))
        for doc_idx, sample in enumerate(self.samples):
            tf: Counter = Counter()
            for tok in tokenized[doc_idx]:
                t_idx = self.vocab.get(tok)
                if t_idx is not None:
                    tf[t_idx] += 1
            sq_sum = 0.0
            for t_idx, count in tf.items():
                val = (1.0 + math.log(count)) * self.idf[t_idx]
                sq_sum += val * val
                if df[t_idx] <= max_inv_df:
                    self.inverted_index[t_idx].append((doc_idx, val))
            self.sample_vectors.append((sample, math.sqrt(sq_sum) or 1.0))

    def predict(self, text: str, include_matches: bool = True) -> Dict[str, Any]:
        if not self.class_names:
            return {
                "predictedIntent": "General Consultation",
                "confidence": 1.0,
                "urgencyOrLevel": "Routine",
                "guidance": "Listen carefully and ask clarifying questions.",
                "detectedScript": detect_script(text),
                "alternatives": [{"intent": "General Consultation", "probability": 1.0}],
                "topMatches": [],
                "engine": "Python 3.11 (TF-IDF + MultinomialNB)",
            }

        tokens = tokenize_multilingual(text)
        n_classes = len(self.class_names)
        tok_ids = [self.vocab[tok] for tok in tokens if tok in self.vocab]
        n_toks = len(tok_ids)

        log_scores = []
        for c in range(n_classes):
            score = self.class_log_priors[c] + n_toks * self.class_default_log_probs[c]
            token_deltas = self.class_token_log_probs[c]
            for t_idx in tok_ids:
                delta = token_deltas.get(t_idx)
                if delta is not None:
                    score += delta
            log_scores.append(score)

        max_log = max(log_scores)
        exp_scores = [math.exp(max(s - max_log, -50.0)) for s in log_scores]
        sum_exp = sum(exp_scores) or 1.0

        # Query TF-IDF vector & fast inverted-index cosine similarity
        query_tf = Counter(tok_ids)
        query_sq = 0.0
        doc_dots: Dict[int, float] = {}
        for t_idx, count in query_tf.items():
            q_val = (1.0 + math.log(count)) * self.idf[t_idx]
            query_sq += q_val * q_val
            postings = self.inverted_index.get(t_idx)
            if postings:
                for doc_idx, d_val in postings:
                    doc_dots[doc_idx] = doc_dots.get(doc_idx, 0.0) + q_val * d_val
        query_norm = math.sqrt(query_sq) or 1.0

        class_max_sim: Dict[str, float] = {}
        top_scores: List[Tuple[float, int]] = []
        for doc_idx, dot in doc_dots.items():
            sample, sv_norm = self.sample_vectors[doc_idx]
            sim = dot / (query_norm * sv_norm)
            label = sample["intentLabel"]
            if sim > class_max_sim.get(label, 0.0):
                class_max_sim[label] = sim
            if include_matches and sim > 0:
                if len(top_scores) < 3:
                    top_scores.append((sim, doc_idx))
                    if len(top_scores) == 3:
                        top_scores.sort(reverse=True)
                elif sim > top_scores[2][0]:
                    top_scores[2] = (sim, doc_idx)
                    top_scores.sort(reverse=True)

        top_matches = []
        if include_matches:
            top_scores.sort(reverse=True)
            for sim, doc_idx in top_scores:
                sample = self.sample_vectors[doc_idx][0]
                top_matches.append({
                    "text": sample["text"],
                    "intentLabel": sample["intentLabel"],
                    "urgencyOrLevel": sample["urgencyOrLevel"],
                    "guidance": sample["guidance"],
                    "similarity": round(sim, 4),
                    "source": sample.get("source", "base-dataset"),
                })

        combined = []
        for c, intent in enumerate(self.class_names):
            nb_prob = exp_scores[c] / sum_exp
            sim_boost = class_max_sim.get(intent, 0.0)
            combined.append((intent, 0.65 * nb_prob + 0.35 * sim_boost))

        total_combined = sum(s for _, s in combined) or 1.0
        alternatives = sorted(
            [{"intent": intent, "probability": round(score / total_combined, 4)} for intent, score in combined],
            key=lambda x: x["probability"],
            reverse=True,
        )[:4]

        best_label = alternatives[0]["intent"]
        confidence = alternatives[0]["probability"]

        meta = self.class_metadata.get(best_label, {})
        urgency_counts: Counter = meta.get("urgencyCounts", Counter())
        default_urg = urgency_counts.most_common(1)[0][0] if urgency_counts else "Routine"
        urgency = urgency_counts.most_common(1)[0][0] if urgency_counts else default_urg

        guidance = (
            top_matches[0]["guidance"]
            if top_matches
            else (meta.get("guidances") or ["Listen carefully and provide structured guidance."])[0]
        )

        return {
            "predictedIntent": best_label,
            "confidence": confidence,
            "urgencyOrLevel": urgency,
            "guidance": guidance,
            "detectedScript": detect_script(text),
            "alternatives": alternatives,
            "topMatches": top_matches,
            "engine": "Python 3.11 (TF-IDF + MultinomialNB)",
        }


def train_and_evaluate(samples: List[Dict[str, Any]], domain: str) -> Tuple[MultinomialNBModel, Dict[str, Any]]:
    by_class: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for s in samples:
        by_class[s["intentLabel"]].append(s)

    train_split: List[Dict[str, Any]] = []
    val_split: List[Dict[str, Any]] = []

    for _, items in by_class.items():
        shuffled = deterministic_shuffle(items, 42 + len(domain))
        if len(shuffled) == 1:
            train_split.append(shuffled[0])
        else:
            val_count = max(1, round(len(shuffled) * 0.2))
            val_split.extend(shuffled[:val_count])
            train_split.extend(shuffled[val_count:])

    eval_model = MultinomialNBModel(train_split, domain)

    if len(train_split) > 600:
        step = max(1, len(train_split) // 600)
        train_eval_subset = train_split[::step][:600]
    else:
        train_eval_subset = train_split
    train_correct = sum(
        1 for s in train_eval_subset
        if eval_model.predict(s["text"], include_matches=False)["predictedIntent"] == s["intentLabel"]
    )
    tp: Counter = Counter()
    fp: Counter = Counter()
    fn: Counter = Counter()
    val_correct = 0

    for s in val_split:
        pred_label = eval_model.predict(s["text"], include_matches=False)["predictedIntent"]
        if pred_label == s["intentLabel"]:
            val_correct += 1
            tp[s["intentLabel"]] += 1
        else:
            fp[pred_label] += 1
            fn[s["intentLabel"]] += 1

    full_model = MultinomialNBModel(samples, domain)
    reverse_vocab = [""] * len(full_model.vocab)
    for term, idx in full_model.vocab.items():
        reverse_vocab[idx] = term

    per_class = []
    f1_sum = 0.0
    for c, label in enumerate(full_model.class_names):
        c_tp, c_fp, c_fn = tp[label], fp[label], fn[label]
        precision = c_tp / (c_tp + c_fp) if (c_tp + c_fp) > 0 else 1.0
        recall = c_tp / (c_tp + c_fn) if (c_tp + c_fn) > 0 else 1.0
        f1 = (2 * precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0
        f1_sum += f1

        token_deltas = full_model.class_token_log_probs[c]
        term_scores = [
            (reverse_vocab[v], delta)
            for v, delta in token_deltas.items()
            if not reverse_vocab[v].startswith(("~", "__")) and "+" not in reverse_vocab[v] and len(reverse_vocab[v]) > 2
        ]
        term_scores.sort(key=lambda x: x[1], reverse=True)

        urgency_counts: Counter = full_model.class_metadata[label]["urgencyCounts"]
        default_urgency = urgency_counts.most_common(1)[0][0] if urgency_counts else "Standard"

        per_class.append({
            "label": label,
            "support": len(by_class[label]),
            "precision": round(precision, 3),
            "recall": round(recall, 3),
            "f1": round(f1, 3),
            "topTerms": [t for t, _ in term_scores[:5]],
            "defaultUrgency": default_urgency,
        })

    train_acc = train_correct / len(train_eval_subset) if train_eval_subset else 1.0
    val_acc = val_correct / len(val_split) if val_split else train_acc
    macro_f1 = f1_sum / len(per_class) if per_class else 1.0

    report = {
        "domain": domain,
        "engine": "Python 3.11 (TF-IDF + MultinomialNB)",
        "totalSamples": len(samples),
        "trainSamples": len(train_split),
        "validationSamples": len(val_split),
        "vocabularySize": len(full_model.vocab),
        "classCount": len(full_model.class_names),
        "trainAccuracy": round(train_acc, 4),
        "validationAccuracy": round(val_acc, 4),
        "macroF1": round(macro_f1, 4),
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "perClass": per_class,
    }
    return full_model, report


DATASET_SPECS = [
    ("healthcare", "healthcare_symptoms.csv", "hc", "Healthcare & Clinical Triage"),
    ("fitness", "fitness_coaching.csv", "ft", "Fitness, Strength & Mobility"),
    ("interview", "interview_rubric.csv", "iv", "Technical & HR Interviews"),
    ("dsa", "dsa_algorithms.csv", "ds", "Data Structures & Algorithms"),
    ("coding", "coding_languages.csv", "cd", "Coding & All Programming Languages"),
]
DOMAIN_ORDER = tuple(spec[0] for spec in DATASET_SPECS) + ("custom",)


class PythonMLRegistry:
    def __init__(self, base_dir: Path, skip_initial_train: bool = False):
        self.base_dir = base_dir
        self.datasets_dir = base_dir.parent / "datasets"
        self.model_artifact_path = base_dir / "trained_models.pkl"
        self.base_samples: Dict[str, List[Dict[str, Any]]] = {spec[0]: [] for spec in DATASET_SPECS}
        self.models: Dict[str, MultinomialNBModel] = {}
        self.reports: Dict[str, Dict[str, Any]] = {}
        self._load_datasets()
        if skip_initial_train:
            return
        if not self._try_load_cached():
            self.retrain_all([])

    def _dataset_fingerprint(self) -> List[Tuple[str, int, int]]:
        fp: List[Tuple[str, int, int]] = []
        for _domain, filename, _prefix, _label in DATASET_SPECS:
            filepath = self.datasets_dir / filename
            if filepath.exists():
                st = filepath.stat()
                fp.append((filename, int(st.st_size), int(st.st_mtime_ns)))
            else:
                fp.append((filename, 0, 0))
        return fp

    def _try_load_cached(self) -> bool:
        if not self.model_artifact_path.exists():
            return False
        try:
            with self.model_artifact_path.open("rb") as pf:
                payload = pickle.load(pf)
            if payload.get("fingerprint") != self._dataset_fingerprint():
                return False
            models = payload.get("models")
            reports = payload.get("reports")
            if isinstance(models, dict) and isinstance(reports, dict) and all(d in models and d in reports for d in DOMAIN_ORDER):
                self.models = models
                self.reports = reports
                return True
        except Exception:
            return False
        return False

    def _load_csv(self, filename: str, domain: str, prefix: str) -> List[Dict[str, Any]]:
        rows: List[Dict[str, Any]] = []
        filepath = self.datasets_dir / filename
        if not filepath.exists():
            return rows
        with filepath.open("r", encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            for idx, r in enumerate(reader, start=1):
                text = (r.get("text") or "").strip()
                intent = (r.get("intentLabel") or "").strip()
                if text and intent:
                    rows.append({
                        "id": f"{prefix}-{idx}",
                        "text": text,
                        "intentLabel": intent,
                        "urgencyOrLevel": (r.get("urgencyOrLevel") or "Routine").strip(),
                        "language": (r.get("language") or "English").strip(),
                        "guidance": (r.get("guidance") or "").strip(),
                        "domain": domain,
                        "source": "base-dataset",
                    })
        return rows

    def _load_datasets(self) -> None:
        for domain, filename, prefix, _label in DATASET_SPECS:
            self.base_samples[domain] = self._load_csv(filename, domain, prefix)

    def _dataset_manifest(self) -> List[Dict[str, Any]]:
        manifest = []
        for domain, filename, _prefix, label in DATASET_SPECS:
            rows = self.base_samples.get(domain, [])
            intents = sorted({r["intentLabel"] for r in rows})
            manifest.append({
                "domain": domain,
                "filename": f"server/datasets/{filename}",
                "label": label,
                "rowCount": len(rows),
                "intentCount": len(intents),
            })
        return manifest

    def retrain_all(self, custom_examples: Optional[List[Dict[str, Any]]] = None) -> List[Dict[str, Any]]:
        custom = custom_examples or []
        norm_custom = []
        for ex in custom:
            if ex.get("text") and ex.get("intentLabel"):
                norm_custom.append({
                    "id": ex.get("id", "custom"),
                    "text": str(ex["text"]),
                    "intentLabel": str(ex["intentLabel"]),
                    "urgencyOrLevel": str(ex.get("urgencyOrLevel", "Routine")),
                    "language": str(ex.get("language", "English")),
                    "guidance": str(ex.get("guidance", "")),
                    "domain": str(ex.get("domain", "custom")),
                    "source": "user-custom",
                })

        all_samples: List[Dict[str, Any]] = []
        for domain, _filename, _prefix, _label in DATASET_SPECS:
            base = self.base_samples.get(domain, [])
            domain_samples = base + [s for s in norm_custom if s["domain"] == domain]
            all_samples.extend(base)
            model, report = train_and_evaluate(domain_samples, domain)
            self.models[domain] = model
            self.reports[domain] = report

        all_samples.extend(norm_custom)
        custom_model, custom_report = train_and_evaluate(all_samples, "custom")
        self.models["custom"] = custom_model
        self.reports["custom"] = custom_report

        # Save all trained Python models into pickle artifact (only base-dataset runs populate cache)
        if not norm_custom:
            try:
                with self.model_artifact_path.open("wb") as pf:
                    pickle.dump(
                        {
                            "fingerprint": self._dataset_fingerprint(),
                            "models": self.models,
                            "reports": self.reports,
                        },
                        pf,
                    )
            except OSError:
                pass

        return [self.reports[d] for d in DOMAIN_ORDER if d in self.reports]

    def get_status(self, domain: Optional[str] = None) -> Dict[str, Any]:
        if domain and domain in self.models:
            samples = self.models[domain].samples[:150]
        else:
            combined: List[Dict[str, Any]] = []
            for spec in DATASET_SPECS:
                combined.extend(self.base_samples.get(spec[0], []))
            samples = combined[:150]
        return {
            "engine": "Python 3.11 (TF-IDF + MultinomialNB)",
            "datasets": self._dataset_manifest(),
            "reports": [self.reports[d] for d in DOMAIN_ORDER if d in self.reports],
            "samples": samples,
        }

    def classify(
        self,
        text: str,
        domain: str = "healthcare",
        custom_examples: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        custom = [
            ex for ex in (custom_examples or [])
            if ex.get("text") and ex.get("intentLabel") and (domain == "custom" or ex.get("domain") == domain)
        ]
        if custom:
            if domain in self.base_samples:
                base = list(self.base_samples[domain])
            else:
                base = []
                for spec in DATASET_SPECS:
                    base.extend(self.base_samples.get(spec[0], []))
            norm_custom = [
                {
                    "id": ex.get("id", "custom"),
                    "text": str(ex["text"]),
                    "intentLabel": str(ex["intentLabel"]),
                    "urgencyOrLevel": str(ex.get("urgencyOrLevel", "Routine")),
                    "language": str(ex.get("language", "English")),
                    "guidance": str(ex.get("guidance", "")),
                    "domain": str(ex.get("domain", domain)),
                    "source": "user-custom",
                }
                for ex in custom
            ]
            temp_model = MultinomialNBModel(base + norm_custom, domain)
            return temp_model.predict(text)

        model = self.models.get(domain) or self.models["healthcare"]
        return model.predict(text)


def run_serve_loop(registry: PythonMLRegistry) -> None:
    sys.stdout.write(json.dumps({"ready": True, "engine": "Python 3.11"}) + "\n")
    sys.stdout.flush()

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get("id")
            action = req.get("action")

            if action == "status":
                result = registry.get_status(req.get("domain"))
            elif action == "retrain":
                reports = registry.retrain_all(req.get("customExamples") or [])
                result = {
                    "engine": "Python 3.11 (TF-IDF + MultinomialNB)",
                    "reports": reports,
                    "retrainedWithCustomCount": len(req.get("customExamples") or []),
                }
            elif action == "classify":
                result = registry.classify(
                    text=str(req.get("text", "")),
                    domain=str(req.get("domain", "healthcare")),
                    custom_examples=req.get("customExamples") or [],
                )
            else:
                raise ValueError(f"Unknown action: {action}")

            sys.stdout.write(json.dumps({"id": req_id, "ok": True, "result": result}) + "\n")
            sys.stdout.flush()
        except Exception as exc:
            sys.stdout.write(json.dumps({"id": req_id, "ok": False, "error": str(exc)}) + "\n")
            sys.stdout.flush()


def main() -> None:
    parser = argparse.ArgumentParser(description="Python ML Engine for Meet Gram AI")
    parser.add_argument("--serve", action="store_true", help="Run JSON-RPC loop over stdin/stdout")
    parser.add_argument("command", nargs="?", default="train", choices=["train", "status", "classify"])
    parser.add_argument("--domain", default="healthcare")
    parser.add_argument("--text", default="")
    args = parser.parse_args()

    is_train_cmd = (not args.serve) and (args.command == "train")
    registry = PythonMLRegistry(Path(__file__).resolve().parent, skip_initial_train=is_train_cmd)

    if args.serve:
        run_serve_loop(registry)
        return

    if args.command == "train":
        reports = registry.retrain_all([])
        print(json.dumps({"engine": "Python 3.11", "reports": reports}, indent=2, ensure_ascii=False))
    elif args.command == "status":
        print(json.dumps(registry.get_status(args.domain), indent=2, ensure_ascii=False))
    elif args.command == "classify":
        print(json.dumps(registry.classify(args.text, args.domain), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
