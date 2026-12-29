// Time-of-day looks. sun: direction TOWARD the sun.
export const SUN_DIR = [-0.70, 0.56, -0.44];
export const MODES = {
  day:   { label:'Day',   sun:[1.0,.93,.82], sunI:3.6, sky:[.62,.78,1.0], skyI:1.05, lamps:.3, glow:.55, exposure:.92, env:1.0, city:0.0 },
  dusk:  { label:'Dusk',  sun:[1.0,.62,.38], sunI:0.0, sky:[.50,.52,.80], skyI:.42, garden:1.7, lamps:.62, glow:1.0, exposure:1.0, env:1.0, city:.8 },
  night: { label:'Night', sun:[.55,.65,1.0], sunI:0.0, sky:[.22,.30,.55], skyI:.09, garden:2.2, lamps:.62, glow:1.0, exposure:1.05, env:1.0, city:1.0 },
};
