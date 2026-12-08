---
order: 3
anchor: point-clouds
title: Real-time point cloud rendering
when: "" # TODO(Daniel): years
where: UMD Immersive Media Design Lab · NASA Mixed Reality Exploration Toolkit
stack: [Unity, C#, octree LOD, HLSL compute shaders, VR]
figure: points
fig_caption: "Move the point budget to see level-of-detail streaming: the renderer draws coarse samples first and refines. Show the octree cells at each depth. Drag to turn. Synthetic weather-like volume."
built: >-
  An octree-based LOD renderer that streams massive weather datasets into Unity in VR: 80 million
  points at 50 frames per second, against a threading bottleneck. Then a move toward HLSL compute
  shaders to rasterize point clouds inside Unity, which previously existed only in OpenGL.
# TODO(Daniel): what it taught you.
lesson: ""
---
Rendering for scientific weather data in VR, built with NASA's Mixed Reality Exploration Toolkit.
