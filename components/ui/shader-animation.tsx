"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export function ShaderAnimation() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const vertexShader = `
      void main() {
        gl_Position = vec4(position, 1.0);
      }
    `;

    const fragmentShader = `
      precision highp float;
      uniform vec2 resolution;
      uniform float time;

      void main() {
        vec2 uv = (gl_FragCoord.xy * 2.0 - resolution.xy) / min(resolution.x, resolution.y);
        float t = time * 0.05;
        float lineWidth = 0.002;
        vec3 energy = vec3(0.0);

        for (int channel = 0; channel < 3; channel++) {
          for (int i = 0; i < 5; i++) {
            float distanceToLine = abs(
              fract(t - 0.01 * float(channel) + float(i) * 0.01) * 5.0
              - length(uv)
              + mod(uv.x + uv.y, 0.2)
            );
            energy[channel] += lineWidth * float(i * i) / max(distanceToLine, 0.003);
          }
        }

        float intensity = clamp(max(energy.r, max(energy.g, energy.b)) * 0.65, 0.0, 1.0);
        vec3 royalPurple = vec3(0.33, 0.15, 0.56);
        vec3 electricLime = vec3(0.78, 0.95, 0.16);
        vec3 glow = mix(royalPurple, electricLime, clamp(intensity * 0.8, 0.0, 1.0));
        gl_FragColor = vec4(glow, intensity * 0.55);
      }
    `;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (error) {
      console.error("ShaderAnimation could not initialize WebGL.", error);
      return;
    }

    const camera = new THREE.Camera();
    camera.position.z = 1;
    const scene = new THREE.Scene();
    const geometry = new THREE.PlaneGeometry(2, 2);
    const uniforms = {
      time: { value: 0 },
      resolution: { value: new THREE.Vector2() },
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
    });

    scene.add(new THREE.Mesh(geometry, material));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const renderFrame = (time = 0) => {
      uniforms.time.value = time / 1000;
      renderer.render(scene, camera);
    };

    const resize = () => {
      const { clientWidth, clientHeight } = container;
      if (!clientWidth || !clientHeight) return;

      renderer.setSize(clientWidth, clientHeight, false);
      uniforms.resolution.value.set(renderer.domElement.width, renderer.domElement.height);
      renderFrame(performance.now());
    };

    let animationFrame: number | null = null;
    const animate = (time: number) => {
      renderFrame(time);
      animationFrame = window.requestAnimationFrame(animate);
    };
    const startAnimation = () => {
      if (animationFrame === null) {
        animationFrame = window.requestAnimationFrame(animate);
      }
    };
    const stopAnimation = () => {
      if (animationFrame !== null) {
        window.cancelAnimationFrame(animationFrame);
        animationFrame = null;
      }
      renderFrame(performance.now());
    };

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionPreferenceChange = (event: MediaQueryListEvent) => {
      if (event.matches) stopAnimation();
      else startAnimation();
    };
    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);

    resizeObserver?.observe(container);
    window.addEventListener("resize", resize);
    motionPreference.addEventListener("change", onMotionPreferenceChange);
    resize();
    if (motionPreference.matches) renderFrame(performance.now());
    else startAnimation();

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      motionPreference.removeEventListener("change", onMotionPreferenceChange);
      if (animationFrame !== null) window.cancelAnimationFrame(animationFrame);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={containerRef} className="shader-animation" aria-hidden="true" />;
}
