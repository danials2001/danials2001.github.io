---
order: 3
anchor: point-clouds
title: Real-time point cloud rendering
when: Oct 2022 – May 2023
where: NASA / UMD Immersive Media Design Lab · advised by Dr. Roger Eastman
stack: [Unity, C#, octree LOD, frustum and occlusion culling, point decimation, HLSL compute shaders, VR]
figure: points
fig_caption: "Move the point budget to see level-of-detail streaming: the renderer draws coarse samples first and refines. Show the octree cells at each depth. Drag to turn. Synthetic weather-like volume."
built: >-
  An end-to-end point cloud streaming system for MRET: octree level-of-detail reduction, frustum and
  occlusion culling, and point decimation, sustaining 60 frames per second for 80–100 million points in VR.
  Then a move toward HLSL compute shaders to rasterize point clouds inside Unity, which previously
  existed only in OpenGL.
# TODO(Daniel): what it taught you.
lesson: ""
---
Rendering massive weather datasets in VR for the NASA Mixed Reality Engineering Toolkit (MRET).
