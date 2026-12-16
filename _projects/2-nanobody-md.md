---
order: 2
anchor: nanobody-md
title: Nanobody–antigen molecular dynamics
when: "2026"
org: ""
summary: An OpenMM simulation of nanobody Nb20 bound to the SARS-CoV-2 spike receptor-binding domain.
tools: [OpenMM, PDBFixer, MDAnalysis, PDB 7JVB]
---
A molecular dynamics simulation of PDB 7JVB: nanobody Nb20 bound to the SARS-CoV-2 spike
receptor-binding domain. I repaired the crystal structure, solvated and equilibrated the system, ran a
production simulation, and ranked the interface contacts by how long each one held during the trajectory.

This was one short run with no replicates, so it does not say anything about binding affinity. It was a
first, complete pass through the workflow.
