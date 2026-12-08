---
order: 5
anchor: nanobody-md
title: Nanobody–antigen molecular dynamics
when: 2026
where: Independent
stack: [OpenMM, PDB 7JVB, explicit solvent]
figure: nanobody
fig_caption: "Press Play to run thermal motion. Interface contacts are scored by the fraction of frames they survive; the list ranks them live. Drag to turn. Schematic chains and synthetic motion, not the 7JVB coordinates or the real trajectory."
built: >-
  Repaired the crystal structure, solvated and equilibrated it, ran production MD, and ranked
  interface contacts by how well each survived the trajectory.
lesson: >-
  What it did not show: one short run with no replicates says nothing about binding affinity.
---
An OpenMM simulation of <span class="mono">PDB 7JVB</span>: nanobody Nb20 bound to the SARS-CoV-2
spike receptor-binding domain.
