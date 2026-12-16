---
order: 7
anchor: point-clouds
title: Real-time point cloud rendering in VR
when: 2022–2023
org: NASA / UMD Immersive Media Design Lab · Advisor Dr. Roger Eastman
summary: Streaming 80–100 million weather data points at 60 FPS in VR for NASA's MRET.
tools: [Unity, C#, octrees, frustum and occlusion culling, HLSL compute shaders]
---
NASA's Mixed Reality Engineering Toolkit (MRET) needed to show very large weather datasets in VR. I built
an end-to-end point cloud streaming system with octree level of detail, frustum and occlusion culling, and
point decimation. It held 60 frames per second with 80 to 100 million points. I then started moving the
rasterization into HLSL compute shaders inside Unity, which until then only existed in OpenGL.
