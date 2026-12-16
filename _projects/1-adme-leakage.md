---
order: 1
anchor: adme-leakage
title: Data leakage in drug-property benchmarks
when: "2026"
org: Google
summary: How much train/test leakage inflates scores on ADME benchmarks, with TxGemma and classical baselines.
tools: [TxGemma, classical baselines, ADME benchmarks, matched-size controls]
---
I scoped and mentored an eight-week project on train/test leakage in ADME (absorption, distribution,
metabolism, excretion) benchmarks. The project compared TxGemma with classical baselines and used
matched-size controls, so that a change in score could be traced to the split and not to the amount of data.

What I took from it: a naive evaluation can make a model look much better than it is, and these models
behave very differently from one biological task to the next.
