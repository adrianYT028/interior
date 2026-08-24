/* AVM Interiors — 360 degree virtual tour viewer.
 *
 * Renders equirectangular panoramas with WebGL: a full-screen quad where every
 * fragment turns its screen position into a view ray and samples the panorama.
 * Colour grading simulates the lighting controls (fixtures on/off, day/night)
 * from a single exposure; where a real night panorama exists for a location it
 * is swapped in instead.
 *
 * To use your own spaces, export equirectangular 2:1 panoramas (4096x2048 is a
 * good balance), drop them in assets/img/pano/ and edit the TOURS data below.
 */
(function () {
  'use strict';

  var DEG = Math.PI / 180;

  /* ----------------------------------------------------------------------- *
   * Tour content
   * ----------------------------------------------------------------------- */
  var TOURS = {
    'residential-lounge': {
      title: 'Residential Lounge',
      subtitle: 'Complete Home Interior',
      start: 'lounge',
      locations: [
        {
          id: 'lounge',
          index: '01',
          name: 'Main Lounge',
          caption: 'Feature stone wall, media unit and fireplace',
          pano: 'assets/img/pano/wooden_lounge.jpg',
          hotspots: [
            { to: 'garden', yaw: 26, pitch: -6 },
            { to: 'dining', yaw: 118, pitch: -6 },
          ],
          supports: { lights: true, dayNight: true },
        },
        {
          id: 'garden',
          index: '02',
          name: 'Garden Room',
          caption: 'Glazed garden room with full-height planting',
          pano: 'assets/img/pano/glasshouse_interior.jpg',
          hotspots: [
            { to: 'lounge', yaw: -22, pitch: -6 },
            { to: 'dining', yaw: 130, pitch: -6 },
          ],
          supports: { lights: true, dayNight: true },
          outdoor: true,
        },
        {
          id: 'dining',
          index: '03',
          name: 'Dining Nook',
          caption: 'Compact dining with a window seat',
          pano: 'assets/img/pano/kiara_interior.jpg',
          hotspots: [{ to: 'lounge', yaw: 18, pitch: -6 }],
          supports: { lights: true, dayNight: true },
        },
      ],
    },

    'restaurant-cafe': {
      title: 'Restaurant & Café',
      subtitle: 'Hospitality Interior',
      start: 'dining',
      locations: [
        {
          id: 'dining',
          index: '01',
          name: 'Main Dining',
          caption: 'Main dining room with an open fireplace',
          pano: 'assets/img/pano/warm_restaurant.jpg',
          // A real evening exposure of the same room, used when Night is on.
          night: 'assets/img/pano/warm_restaurant_night.jpg',
          hotspots: [{ to: 'cafe', yaw: 24, pitch: -6 }],
          supports: { lights: true, dayNight: true },
        },
        {
          id: 'cafe',
          index: '02',
          name: 'Café Corner',
          caption: 'Counter seating and soft pendant lighting',
          pano: 'assets/img/pano/comfy_cafe.jpg',
          hotspots: [{ to: 'dining', yaw: -20, pitch: -6 }],
          supports: { lights: true, dayNight: true },
        },
      ],
    },

    'heritage-hall': {
      title: 'Heritage Hall',
      subtitle: 'Restoration & Event Space',
      start: 'entrance',
      locations: [
        {
          id: 'entrance',
          index: '01',
          name: 'Entrance',
          caption: 'Restored entrance with stone flooring',
          pano: 'assets/img/pano/entrance_hall.jpg',
          hotspots: [{ to: 'hall', yaw: 10, pitch: -6 }],
          supports: { lights: true, dayNight: true },
        },
        {
          id: 'hall',
          index: '02',
          name: 'Mirrored Hall',
          caption: 'Panelled walls, mirrors and parquet',
          pano: 'assets/img/pano/mirrored_hall.jpg',
          hotspots: [
            { to: 'gallery', yaw: 22, pitch: -6 },
            { to: 'entrance', yaw: -150, pitch: -6 },
          ],
          supports: { lights: true, dayNight: true },
        },
        {
          id: 'gallery',
          index: '03',
          name: 'Gallery Room',
          caption: 'Decorative plasterwork and chandeliers',
          pano: 'assets/img/pano/ballroom.jpg',
          hotspots: [{ to: 'hall', yaw: -24, pitch: -6 }],
          supports: { lights: true, dayNight: true },
        },
      ],
    },
  };

  /* ----------------------------------------------------------------------- *
   * Shaders
   * ----------------------------------------------------------------------- */
  var VERT = [
    'attribute vec2 aPos;',
    'varying vec2 vNdc;',
    'void main(){ vNdc = aPos; gl_Position = vec4(aPos, 0.0, 1.0); }',
  ].join('\n');

  var FRAG = [
    'precision highp float;',
    'uniform sampler2D map;',
    'uniform float uExposure;',
    'uniform float uAmbient;',
    'uniform float uGlow;',
    'uniform float uCool;',
    'uniform float uContrast;',
    'uniform float uYaw;',
    'uniform float uPitch;',
    'uniform float uTanHalfFov;',
    'uniform float uAspect;',
    'varying vec2 vNdc;',
    'const vec3 W = vec3(0.2126, 0.7152, 0.0722);',
    'const vec3 WARM = vec3(1.0, 0.72, 0.36);',
    'const vec3 MOON = vec3(0.42, 0.55, 0.95);',
    'void main() {',
    '  vec3 d = normalize(vec3(vNdc.x * uAspect * uTanHalfFov, vNdc.y * uTanHalfFov, -1.0));',
    '  float cp = cos(uPitch), sp = sin(uPitch);',
    '  d = vec3(d.x, d.y * cp - d.z * sp, d.y * sp + d.z * cp);',
    '  float cy = cos(uYaw), sy = sin(uYaw);',
    '  d = vec3(d.x * cy + d.z * sy, d.y, -d.x * sy + d.z * cy);',
    '  vec2 vUv = vec2(atan(d.x, -d.z) / 6.28318530718 + 0.5,',
    '                  asin(clamp(d.y, -1.0, 1.0)) / 3.14159265359 + 0.5);',
    '  vec3 c = texture2D(map, vUv).rgb;',
    '  float lum = dot(c, W);',
    // ambient / daylight component, optionally shifted to cool moonlight
    '  vec3 ambient = mix(c, vec3(lum) * MOON, uCool) * uAmbient;',
    // emissive fixtures: fixtures and lit surfaces live in the top luminance band
    '  float e = smoothstep(0.62, 0.98, lum);',
    '  vec3 emissive = e * e * WARM * c * uGlow;',
    // daylight through glazing survives even with fixtures off
    '  float window = smoothstep(0.88, 1.0, lum) * (1.0 - uCool);',
    '  vec3 daylight = window * c * 0.55;',
    '  vec3 col = (ambient + emissive + daylight) * uExposure;',
    '  col = mix(vec3(dot(col, W)), col, uContrast);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}',
  ].join('\n');

  /* Lighting presets: fixtures on/off x day/night x indoor/outdoor. */
  function preset(lights, night, outdoor) {
    if (night) {
      if (outdoor) {
        return lights
          ? { exposure: 0.95, ambient: 0.3, glow: 1.5, cool: 0.6, contrast: 1.1 }
          : { exposure: 0.85, ambient: 0.22, glow: 0.15, cool: 0.9, contrast: 0.98 };
      }
      return lights
        ? { exposure: 1, ambient: 0.22, glow: 1.9, cool: 0.45, contrast: 1.12 }
        : { exposure: 0.8, ambient: 0.14, glow: 0.1, cool: 0.92, contrast: 0.95 };
    }
    return lights
      ? { exposure: 1, ambient: 1, glow: 0.55, cool: 0, contrast: 1.06 }
      : { exposure: 0.98, ambient: 0.86, glow: 0, cool: 0.06, contrast: 1 };
  }

  /* A real night panorama already carries the darkness, so don't grade it too. */
  var NEUTRAL = { exposure: 1, ambient: 1, glow: 0.55, cool: 0, contrast: 1.06 };

  /* ----------------------------------------------------------------------- *
   * Icons
   * ----------------------------------------------------------------------- */
  function svg(paths, cls, extra) {
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"' +
      ' stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="' +
      cls +
      '" aria-hidden="true">' +
      paths +
      '</svg>' +
      (extra || '')
    );
  }
  var I = {
    bulbOn:
      '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"></path><path d="M9 18h6"></path><path d="M10 22h4"></path>',
    bulbOff:
      '<path d="M16.8 11.2c.8-.9 1.2-2 1.2-3.2a6 6 0 0 0-9.3-5"></path><path d="m2 2 20 20"></path><path d="M6.3 6.3a4.67 4.67 0 0 0 1.2 5.2c.7.7 1.3 1.5 1.5 2.5"></path><path d="M9 18h6"></path><path d="M10 22h4"></path>',
    moon:
      '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"></path>',
    sun:
      '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path>',
    compass:
      '<circle cx="12" cy="12" r="10"></circle><path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"></path>',
    grid:
      '<rect width="7" height="7" x="3" y="3" rx="1"></rect><rect width="7" height="7" x="14" y="3" rx="1"></rect><rect width="7" height="7" x="14" y="14" rx="1"></rect><rect width="7" height="7" x="3" y="14" rx="1"></rect>',
    arrowLeft: '<path d="m12 19-7-7 7-7"></path><path d="M19 12H5"></path>',
    chevL: '<path d="m15 18-6-6 6-6"></path>',
    chevR: '<path d="m9 18 6-6-6 6"></path>',
    expand:
      '<path d="M8 3H5a2 2 0 0 0-2 2v3"></path><path d="M21 8V5a2 2 0 0 0-2-2h-3"></path><path d="M3 16v3a2 2 0 0 0 2 2h3"></path><path d="M16 21h3a2 2 0 0 0 2-2v-3"></path>',
    shrink:
      '<path d="M8 3v3a2 2 0 0 1-2 2H3"></path><path d="M21 8h-3a2 2 0 0 1-2-2V3"></path><path d="M3 16h3a2 2 0 0 1 2 2v3"></path><path d="M16 21v-3a2 2 0 0 1 2-2h3"></path>',
    x: '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>',
  };
  I.chevR = '<path d="m9 18 6-6-6-6"></path>';

  var BTN =
    'inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-white/15 bg-black/45 px-4 text-[10px] font-semibold tracking-[0.22em] uppercase text-white/90 backdrop-blur-md transition-colors duration-300 hover:border-[var(--gold)]/60 hover:text-white focus-visible:ring-2 focus-visible:ring-[var(--gold)]/70 focus-visible:outline-none';
  var ROUND =
    'pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white/85 backdrop-blur-md transition-colors duration-300 hover:border-[var(--gold)]/60 hover:text-white focus-visible:ring-2 focus-visible:ring-[var(--gold)]/70 focus-visible:outline-none';

  /* ----------------------------------------------------------------------- *
   * Boot
   * ----------------------------------------------------------------------- */
  function param(name) {
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(window.location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
  }

  var root = document.getElementById('tour-root');
  if (!root) return;

  var tour = TOURS[param('p')] || null;
  if (!tour) {
    root.innerHTML =
      '<div class="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">' +
      '<h1 class="font-display text-2xl text-foreground">Tour not found</h1>' +
      '<a href="our-work.html" class="text-[11px] font-semibold tracking-[0.3em] uppercase text-accent-ink">Back to Our Work</a>' +
      '</div>';
    return;
  }

  document.title = '360° Virtual Tour — ' + tour.title + ' — AVM Interiors';

  /* ----------------------------------------------------------------------- *
   * Markup
   * ----------------------------------------------------------------------- */
  root.className = 'fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden bg-black';
  root.innerHTML =
    '<div data-stage class="absolute inset-0"><canvas data-canvas class="block h-full w-full touch-none"></canvas>' +
    '<div data-hotspots class="pointer-events-none absolute inset-0 z-10"></div></div>' +

    '<div data-fade class="pointer-events-none absolute inset-0 bg-black transition-opacity duration-500" style="opacity:1"></div>' +

    '<div data-loading role="status" aria-live="polite" class="absolute inset-0 z-30 flex flex-col items-center justify-center gap-6 bg-[#0b0b0c] px-6 text-center">' +
      '<p class="font-display text-2xl tracking-[0.18em] text-[#f5efe6] sm:text-3xl">AVM INTERIORS</p>' +
      '<p class="text-[10px] font-semibold tracking-[0.42em] uppercase text-[var(--gold)]">360&deg; Tour</p>' +
      '<div class="mt-2 h-px w-40 overflow-hidden bg-white/12"><div class="h-full w-1/3 animate-[tour-load_1.4s_ease-in-out_infinite] bg-[var(--gold)]"></div></div>' +
      '<p data-loading-name class="text-[10px] tracking-[0.3em] uppercase text-white/40"></p>' +
    '</div>' +

    '<div data-error class="absolute inset-0 z-30 hidden flex-col items-center justify-center gap-5 bg-[#0b0b0c] px-6 text-center">' +
      '<p class="text-[10px] font-semibold tracking-[0.42em] uppercase text-[var(--gold)]">Unable to load</p>' +
      '<p data-error-name class="max-w-sm font-display text-xl text-[#f5efe6]"></p>' +
      '<div class="flex flex-wrap items-center justify-center gap-2">' +
        '<button type="button" data-retry class="' + BTN + '">Retry</button>' +
        '<a href="our-work.html" class="' + BTN + '">Exit Tour</a>' +
      '</div>' +
    '</div>' +

    '<div class="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:gap-3 sm:p-5">' +
      '<div class="pointer-events-auto flex flex-col gap-2">' +
        '<a href="our-work.html" class="' + BTN + '" aria-label="Exit the tour">' +
          svg(I.arrowLeft, 'h-4 w-4') + '<span class="hidden sm:inline">Exit</span>' +
        '</a>' +
      '</div>' +
      '<div class="pointer-events-none max-w-[52vw] min-w-0 rounded-full border border-white/10 bg-black/40 px-4 py-2 text-center backdrop-blur-md sm:max-w-none">' +
        '<p data-crumb class="truncate text-[9px] font-semibold tracking-[0.3em] uppercase text-[var(--gold)]"></p>' +
        '<p data-title class="mt-0.5 truncate font-display text-sm text-white sm:text-base"></p>' +
      '</div>' +
      '<div class="pointer-events-auto flex flex-col items-end gap-2">' +
        '<button type="button" data-fullscreen class="' + BTN + '" aria-pressed="false" aria-label="Enter fullscreen">' +
          svg(I.expand, 'h-4 w-4') + '<span class="hidden sm:inline">Fullscreen</span>' +
        '</button>' +
      '</div>' +
    '</div>' +

    '<div class="pointer-events-none absolute inset-x-0 top-1/2 z-20 flex -translate-y-1/2 items-center justify-between px-3 sm:px-5">' +
      '<button type="button" data-prev class="' + ROUND + '" aria-label="Previous location">' + svg(I.chevL, 'h-5 w-5') + '</button>' +
      '<button type="button" data-next class="' + ROUND + '" aria-label="Next location">' + svg(I.chevR, 'h-5 w-5') + '</button>' +
    '</div>' +

    '<div class="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-3 p-3 pb-5 sm:p-5">' +
      '<p class="pointer-events-none text-[9px] tracking-[0.3em] uppercase text-white/45">Drag to look around</p>' +
      '<div class="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2">' +
        '<button type="button" data-lights class="' + BTN + '" aria-pressed="true" aria-label="Toggle interior lighting"></button>' +
        '<button type="button" data-night class="' + BTN + '" aria-pressed="false" aria-label="Toggle day or night"></button>' +
        '<button type="button" data-motion class="' + BTN + ' hidden sm:inline-flex" aria-pressed="false" aria-label="Use device motion">' +
          svg(I.compass, 'h-4 w-4') + '<span>Motion</span>' +
        '</button>' +
        '<button type="button" data-menu-open class="' + BTN + '" aria-label="Open location menu">' +
          svg(I.grid, 'h-4 w-4') + '<span>Locations</span>' +
        '</button>' +
      '</div>' +
    '</div>' +

    '<div data-menu class="pointer-events-none absolute inset-0 z-40 opacity-0 transition-opacity duration-300">' +
      '<button type="button" data-menu-close aria-label="Close location menu" class="absolute inset-0 bg-black/70 backdrop-blur-sm"></button>' +
      '<div data-menu-panel class="absolute inset-x-0 bottom-0 max-h-[76dvh] translate-y-full overflow-y-auto rounded-t-2xl border-t border-white/10 bg-[#0d0d0e]/95 p-5 pb-8 transition-transform duration-300 sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-[360px] sm:translate-x-full sm:translate-y-0 sm:rounded-none sm:border-t-0 sm:border-l">' +
        '<div class="flex items-center justify-between">' +
          '<div>' +
            '<p class="text-[9px] font-semibold tracking-[0.3em] uppercase text-[var(--gold)]">' + tour.subtitle + '</p>' +
            '<p class="mt-1 font-display text-xl text-white">' + tour.title + '</p>' +
          '</div>' +
          '<button type="button" data-menu-close class="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/80" aria-label="Close">' + svg(I.x, 'h-4 w-4') + '</button>' +
        '</div>' +
        '<ul data-menu-list class="mt-5 space-y-1.5"></ul>' +
      '</div>' +
    '</div>';

  var el = {
    canvas: root.querySelector('[data-canvas]'),
    hotspots: root.querySelector('[data-hotspots]'),
    fade: root.querySelector('[data-fade]'),
    loading: root.querySelector('[data-loading]'),
    loadingName: root.querySelector('[data-loading-name]'),
    error: root.querySelector('[data-error]'),
    errorName: root.querySelector('[data-error-name]'),
    retry: root.querySelector('[data-retry]'),
    crumb: root.querySelector('[data-crumb]'),
    title: root.querySelector('[data-title]'),
    prev: root.querySelector('[data-prev]'),
    next: root.querySelector('[data-next]'),
    lights: root.querySelector('[data-lights]'),
    night: root.querySelector('[data-night]'),
    motion: root.querySelector('[data-motion]'),
    menu: root.querySelector('[data-menu]'),
    menuPanel: root.querySelector('[data-menu-panel]'),
    menuList: root.querySelector('[data-menu-list]'),
    fullscreen: root.querySelector('[data-fullscreen]'),
  };

  /* ----------------------------------------------------------------------- *
   * State
   * ----------------------------------------------------------------------- */
  var state = {
    index: Math.max(0, indexOf(tour.start)),
    lights: true,
    night: false,
    motion: false,
    yaw: 0,
    pitch: 0,
    fov: 76,
    grade: preset(true, false, false),
  };

  function indexOf(id) {
    for (var i = 0; i < tour.locations.length; i++) if (tour.locations[i].id === id) return i;
    return 0;
  }
  function current() {
    return tour.locations[state.index];
  }
  function nameOf(id) {
    var i = indexOf(id);
    return tour.locations[i] ? tour.locations[i].name : id;
  }

  /* ----------------------------------------------------------------------- *
   * WebGL
   * ----------------------------------------------------------------------- */
  var gl = el.canvas.getContext('webgl', { antialias: true, alpha: false }) ||
    el.canvas.getContext('experimental-webgl');
  if (!gl) {
    el.loading.innerHTML =
      '<p class="font-display text-xl text-[#f5efe6]">This browser cannot display the 360&deg; tour.</p>' +
      '<a href="our-work.html" class="' + BTN + '">Back to Our Work</a>';
    return;
  }

  function shader(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s) || 'shader compile failed');
    }
    return s;
  }

  var program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  gl.useProgram(program);

  var buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  var aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  var U = {};
  ['map', 'uExposure', 'uAmbient', 'uGlow', 'uCool', 'uContrast', 'uYaw', 'uPitch', 'uTanHalfFov', 'uAspect'].forEach(
    function (n) {
      U[n] = gl.getUniformLocation(program, n);
    }
  );

  var texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.uniform1i(U.map, 0);

  var live = { exposure: 1, ambient: 1, glow: 0.55, cool: 0, contrast: 1.06 };
  var hasTexture = false;

  /* The reference widens the field of view on narrow (portrait) viewports so a
     phone still frames a useful slice of the room. */
  function fovFor(aspect) {
    if (aspect >= 1.2) return 76;
    var vertical = 100 * DEG;
    var deg = (2 * Math.atan(Math.tan(vertical / 2) / Math.max(aspect, 0.35))) / DEG;
    return Math.min(96, Math.max(76, deg));
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var w = Math.max(1, Math.round(el.canvas.clientWidth * dpr));
    var h = Math.max(1, Math.round(el.canvas.clientHeight * dpr));
    if (el.canvas.width !== w || el.canvas.height !== h) {
      el.canvas.width = w;
      el.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    state.fov = fovFor(el.canvas.clientWidth / Math.max(1, el.canvas.clientHeight));
  }

  function render() {
    requestAnimationFrame(render);
    resize();
    if (!hasTexture) return;

    var target = state.grade;
    var k = 0.075;
    live.exposure += (target.exposure - live.exposure) * k;
    live.ambient += (target.ambient - live.ambient) * k;
    live.glow += (target.glow - live.glow) * k;
    live.cool += (target.cool - live.cool) * k;
    live.contrast += (target.contrast - live.contrast) * k;

    state.pitch = Math.max(-85, Math.min(85, state.pitch));

    gl.uniform1f(U.uExposure, live.exposure);
    gl.uniform1f(U.uAmbient, live.ambient);
    gl.uniform1f(U.uGlow, live.glow);
    gl.uniform1f(U.uCool, live.cool);
    gl.uniform1f(U.uContrast, live.contrast);
    gl.uniform1f(U.uYaw, state.yaw * DEG);
    gl.uniform1f(U.uPitch, state.pitch * DEG);
    gl.uniform1f(U.uTanHalfFov, Math.tan((state.fov * DEG) / 2));
    gl.uniform1f(U.uAspect, el.canvas.clientWidth / Math.max(1, el.canvas.clientHeight));

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    placeHotspots();
  }

  /* ----------------------------------------------------------------------- *
   * Hotspots — project each target direction into screen space every frame
   * ----------------------------------------------------------------------- */
  var hotspotNodes = [];

  function buildHotspots() {
    el.hotspots.innerHTML = '';
    hotspotNodes = current().hotspots.map(function (spot) {
      var button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', 'Go to ' + nameOf(spot.to));
      button.className =
        'group pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center opacity-0 transition-opacity duration-300';
      button.innerHTML =
        '<span class="absolute h-11 w-11 animate-ping rounded-full border border-[var(--gold)]/40"></span>' +
        '<span class="relative flex h-9 w-9 items-center justify-center rounded-full border border-[var(--gold)]/70 bg-black/45 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110">' +
          '<span class="h-1.5 w-1.5 rounded-full bg-[var(--gold)] shadow-[0_0_10px_var(--gold)]"></span>' +
        '</span>' +
        '<span class="pointer-events-none absolute top-full mt-2 rounded-full border border-white/10 bg-black/60 px-3 py-1 text-[10px] font-medium tracking-[0.22em] whitespace-nowrap uppercase text-white/90 opacity-0 backdrop-blur-sm transition-opacity duration-300 group-hover:opacity-100">' +
          nameOf(spot.to) +
        '</span>';
      button.addEventListener('click', function () {
        go(indexOf(spot.to));
      });
      el.hotspots.appendChild(button);
      return { spot: spot, node: button };
    });
  }

  function placeHotspots() {
    var w = el.canvas.clientWidth;
    var h = el.canvas.clientHeight;
    var tanHalf = Math.tan((state.fov * DEG) / 2);
    var aspect = w / Math.max(1, h);
    var yaw = state.yaw * DEG;
    var pitch = state.pitch * DEG;
    var cy = Math.cos(-yaw), sy = Math.sin(-yaw);
    var cp = Math.cos(-pitch), sp = Math.sin(-pitch);

    for (var i = 0; i < hotspotNodes.length; i++) {
      var spot = hotspotNodes[i].spot;
      var node = hotspotNodes[i].node;

      var sy2 = Math.sin(spot.yaw * DEG);
      var cy2 = Math.cos(spot.yaw * DEG);
      var sp2 = Math.sin(spot.pitch * DEG);
      var cp2 = Math.cos(spot.pitch * DEG);
      // World direction of the hotspot.
      var x = sy2 * cp2, y = sp2, z = -cy2 * cp2;
      // Undo the camera yaw, then the camera pitch.
      var x1 = x * cy + z * sy;
      var z1 = -x * sy + z * cy;
      var y2 = y * cp - z1 * sp;
      var z2 = y * sp + z1 * cp;

      if (z2 > -0.05) {
        node.style.opacity = '0';
        node.style.pointerEvents = 'none';
        continue;
      }
      var ndcX = x1 / (-z2) / (aspect * tanHalf);
      var ndcY = y2 / (-z2) / tanHalf;
      if (Math.abs(ndcX) > 1.15 || Math.abs(ndcY) > 1.15) {
        node.style.opacity = '0';
        node.style.pointerEvents = 'none';
        continue;
      }
      node.style.left = ((ndcX * 0.5 + 0.5) * 100).toFixed(3) + '%';
      node.style.top = ((0.5 - ndcY * 0.5) * 100).toFixed(3) + '%';
      node.style.opacity = '1';
      node.style.pointerEvents = 'auto';
    }
  }

  /* ----------------------------------------------------------------------- *
   * Panorama loading
   * ----------------------------------------------------------------------- */
  var cache = {};
  var loadToken = 0;

  function sourceFor(location) {
    return state.night && location.night ? location.night : location.pano;
  }

  function loadPanorama() {
    var location = current();
    var src = sourceFor(location);
    var token = ++loadToken;

    el.errorName.textContent = '';
    el.error.classList.add('hidden');
    el.error.classList.remove('flex');
    el.loadingName.textContent = location.name;

    function upload(image) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      hasTexture = true;
      el.loading.classList.add('hidden');
      setTimeout(function () {
        el.fade.style.opacity = '0';
      }, 60);
    }

    if (cache[src]) {
      upload(cache[src]);
      return;
    }

    el.loading.classList.remove('hidden');
    el.fade.style.opacity = '1';

    var image = new Image();
    image.decoding = 'async';
    image.onload = function () {
      if (token !== loadToken) return;
      cache[src] = image;
      upload(image);
    };
    image.onerror = function () {
      if (token !== loadToken) return;
      el.loading.classList.add('hidden');
      el.errorName.textContent = location.name + ' could not be loaded right now.';
      el.error.classList.remove('hidden');
      el.error.classList.add('flex');
    };
    image.src = src;
  }

  /* ----------------------------------------------------------------------- *
   * Navigation + controls
   * ----------------------------------------------------------------------- */
  function syncChrome() {
    var location = current();
    el.crumb.textContent = location.index + ' · ' + tour.title;
    el.title.textContent = location.name;

    var lightsOn = state.lights;
    el.lights.innerHTML =
      svg(lightsOn ? I.bulbOn : I.bulbOff, 'h-4 w-4' + (lightsOn ? ' text-[var(--gold)]' : '')) +
      '<span>' + (lightsOn ? 'Lights On' : 'Lights Off') + '</span>';
    el.lights.setAttribute('aria-pressed', String(lightsOn));
    el.lights.classList.toggle('hidden', !location.supports.lights);

    el.night.innerHTML =
      svg(state.night ? I.moon : I.sun, 'h-4 w-4' + (state.night ? ' text-[var(--gold)]' : '')) +
      '<span>' + (state.night ? 'Night' : 'Day') + '</span>';
    el.night.setAttribute('aria-pressed', String(state.night));
    el.night.classList.toggle('hidden', !location.supports.dayNight);

    el.prev.setAttribute(
      'aria-label',
      'Previous location: ' + tour.locations[(state.index - 1 + tour.locations.length) % tour.locations.length].name
    );
    el.next.setAttribute(
      'aria-label',
      'Next location: ' + tour.locations[(state.index + 1) % tour.locations.length].name
    );

    // A genuine night exposure needs no simulated grading.
    var realNight = state.night && !!location.night;
    state.grade = realNight ? NEUTRAL : preset(state.lights, state.night, !!location.outdoor);

    Array.prototype.forEach.call(el.menuList.children, function (li, i) {
      var button = li.firstChild;
      button.className =
        'flex w-full items-center gap-3 rounded-sm border px-4 py-3 text-left transition-colors duration-300 ' +
        (i === state.index
          ? 'border-[var(--gold)]/60 bg-white/[0.06]'
          : 'border-white/10 hover:border-white/25 hover:bg-white/[0.04]');
    });
  }

  function go(index) {
    if (index === state.index) return;
    state.index = (index + tour.locations.length) % tour.locations.length;
    state.yaw = 0;
    state.pitch = 0;
    el.fade.style.opacity = '1';
    buildHotspots();
    syncChrome();
    loadPanorama();
    closeMenu();
  }

  function step(delta) {
    go(state.index + delta);
  }

  el.prev.addEventListener('click', function () {
    step(-1);
  });
  el.next.addEventListener('click', function () {
    step(1);
  });
  el.retry.addEventListener('click', loadPanorama);

  el.lights.addEventListener('click', function () {
    state.lights = !state.lights;
    syncChrome();
  });
  el.night.addEventListener('click', function () {
    state.night = !state.night;
    syncChrome();
    // Swap in the real night panorama when the location has one.
    if (current().night) loadPanorama();
  });

  /* Location menu */
  tour.locations.forEach(function (location, i) {
    var li = document.createElement('li');
    var button = document.createElement('button');
    button.type = 'button';
    button.innerHTML =
      '<span class="text-[10px] tracking-[0.25em] text-[var(--gold)]">' + location.index + '</span>' +
      '<span class="min-w-0"><span class="block truncate text-sm text-white">' + location.name + '</span>' +
      '<span class="block truncate text-[11px] text-white/45">' + location.caption + '</span></span>';
    button.addEventListener('click', function () {
      go(i);
    });
    li.appendChild(button);
    el.menuList.appendChild(li);
  });

  function openMenu() {
    el.menu.classList.remove('pointer-events-none', 'opacity-0');
    el.menu.classList.add('opacity-100');
    el.menuPanel.classList.remove('translate-y-full', 'sm:translate-x-full');
    el.menuPanel.classList.add('translate-y-0', 'sm:translate-x-0');
  }
  function closeMenu() {
    el.menu.classList.add('pointer-events-none', 'opacity-0');
    el.menu.classList.remove('opacity-100');
    el.menuPanel.classList.add('translate-y-full', 'sm:translate-x-full');
    el.menuPanel.classList.remove('translate-y-0', 'sm:translate-x-0');
  }
  root.querySelector('[data-menu-open]').addEventListener('click', openMenu);
  Array.prototype.forEach.call(root.querySelectorAll('[data-menu-close]'), function (button) {
    button.addEventListener('click', closeMenu);
  });

  /* Fullscreen */
  el.fullscreen.addEventListener('click', function () {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else if (root.requestFullscreen) {
      root.requestFullscreen();
    }
  });
  document.addEventListener('fullscreenchange', function () {
    var on = !!document.fullscreenElement;
    el.fullscreen.innerHTML =
      svg(on ? I.shrink : I.expand, 'h-4 w-4') +
      '<span class="hidden sm:inline">' + (on ? 'Exit Full' : 'Fullscreen') + '</span>';
    el.fullscreen.setAttribute('aria-pressed', String(on));
    el.fullscreen.setAttribute('aria-label', on ? 'Exit fullscreen' : 'Enter fullscreen');
  });

  /* Device motion */
  el.motion.addEventListener('click', function () {
    if (state.motion) {
      state.motion = false;
      el.motion.setAttribute('aria-pressed', 'false');
      return;
    }
    function enable() {
      state.motion = true;
      el.motion.setAttribute('aria-pressed', 'true');
      window.addEventListener('deviceorientation', onOrientation);
    }
    var api = window.DeviceOrientationEvent;
    if (api && typeof api.requestPermission === 'function') {
      api.requestPermission().then(function (result) {
        if (result === 'granted') enable();
      });
    } else if (api) {
      enable();
    }
  });
  function onOrientation(event) {
    if (!state.motion) return;
    if (typeof event.alpha === 'number') state.yaw = -event.alpha;
    if (typeof event.beta === 'number') state.pitch = Math.max(-85, Math.min(85, event.beta - 90));
  }

  /* Drag to look around */
  var drag = null;
  el.canvas.addEventListener('pointerdown', function (event) {
    drag = { x: event.clientX, y: event.clientY, id: event.pointerId };
    state.motion = false;
    el.motion.setAttribute('aria-pressed', 'false');
    try {
      el.canvas.setPointerCapture(event.pointerId);
    } catch (err) {
      /* best effort */
    }
  });
  el.canvas.addEventListener('pointermove', function (event) {
    if (!drag || event.pointerId !== drag.id) return;
    var perPixel = state.fov / Math.max(1, el.canvas.clientHeight);
    state.yaw -= (event.clientX - drag.x) * perPixel;
    state.pitch += (event.clientY - drag.y) * perPixel;
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  function endDrag() {
    drag = null;
  }
  el.canvas.addEventListener('pointerup', endDrag);
  el.canvas.addEventListener('pointercancel', endDrag);

  /* Keyboard */
  window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      closeMenu();
      return;
    }
    if (event.target && event.target.closest && event.target.closest('button')) return;
    if (event.key === 'PageDown' || event.key === 'ArrowRight') step(1);
    else if (event.key === 'PageUp' || event.key === 'ArrowLeft') step(-1);
  });

  /* ----------------------------------------------------------------------- *
   * Start
   * ----------------------------------------------------------------------- */
  closeMenu();
  buildHotspots();
  syncChrome();
  el.fullscreen.innerHTML = svg(I.expand, 'h-4 w-4') + '<span class="hidden sm:inline">Fullscreen</span>';
  loadPanorama();
  render();
})();
