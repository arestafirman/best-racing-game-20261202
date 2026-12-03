// Neon Rain — configuration and constants.
// All tuning values for the night street race live here so the rest of
// the game reads plain numbers instead of magic literals.

(function (global) {
  'use strict';

  var CFG = {
    // Canvas the game draws into (the page is fixed at this size).
    viewW: 1280,
    viewH: 800,

    // World the track lives in.
    worldW: 2600,
    worldH: 1700,

    // Track.
    trackWidth: 118,
    trackHalf: 59,
    lapCount: 3,

    // Car physics (units: pixels, seconds).
    carLength: 46,
    carWidth: 22,
    accel: 430,
    brake: 620,
    reverseAccel: 220,
    maxSpeed: 560,
    maxReverse: 160,
    drag: 0.55,
    offTrackDrag: 2.4,
    grip: 7.5,
    puddleGrip: 3.4,
    steerRate: 2.9,
    driftThreshold: 0.55,

    // Race flow.
    countdownStep: 0.9,
    resultsHold: 1.2,

    // Rain.
    rainDrops: 260,
    rainSpeed: 900,

    // Colours.
    asphalt: '#15161d',
    asphaltEdge: '#23242e',
    neonPink: '#ff2e88',
    neonCyan: '#22e6ff',
    neonYellow: '#ffd23e',
    grassDark: '#0a0d12',
    building: '#10131c',
    buildingLit: '#1b2133'
  };

  // The six cars on the grid. The player is index 0. Every rival has its
  // own body shape, colour, name and a small skill spread so the field
  // does not drive in lock-step.
  var CARS = [
    { name: 'Komet-7',  color: '#ffd23e', dark: '#a8840a', shape: 'hatch',  skill: 1.00, player: true  },
    { name: 'Biru-9',   color: '#2f7bff', dark: '#123a7d', shape: 'sedan',  skill: 0.985, player: false },
    { name: 'Merah-3',  color: '#ff3b30', dark: '#7d130d', shape: 'coupe',  skill: 0.975, player: false },
    { name: 'Ungu-21',  color: '#9b5cff', dark: '#4a238f', shape: 'van',    skill: 0.96,  player: false },
    { name: 'Hijau-5',  color: '#2fd673', dark: '#0e6b34', shape: 'roadster', skill: 0.99, player: false },
    { name: 'Oren-12',  color: '#ff8a1e', dark: '#8a4a05', shape: 'taxi',   skill: 0.965, player: false }
  ];

  global.NR_CONFIG = CFG;
  global.NR_CARS = CARS;
})(window);
