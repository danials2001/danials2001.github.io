---
order: 4
anchor: adme-leakage
title: Data leakage in drug-property benchmarks
when: 2026
where: Google
stack: [TxGemma, classical baselines, ADME benchmarks, matched-size controls]
figure: leakage
fig_caption: "Each point is a molecule; each cluster is one scaffold. Switch between a random split and a scaffold split. Lines join a test molecule to a near-duplicate in the training set. Toy data: it shows the mechanism, not the project's results."
built: >-
  Scoped and mentored an eight-week project that evaluated leakage in ADME benchmarks, comparing
  TxGemma against classical baselines with matched-size controls.
lesson: >-
  How easily a naive evaluation misleads, and how differently these models behave across biological tasks.
---
An evaluation of how much train–test leakage inflates scores on standard drug-property benchmarks.
