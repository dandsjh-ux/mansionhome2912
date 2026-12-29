// Single source of truth for the house. Metres. +X east, +Z south, towers are to the NORTH (-Z).
// Floors at y = 0, 4, 8. Clear ceiling height 3.6. Every wall sits on a 0.5 m grid line
// (the baked light volume relies on that, so keep it when editing).
export const FLOOR_H = 4, CEIL = 3.6;

// f: storey. Rect is wall-centre to wall-centre. floor/ceil/wall are material names.
export const ROOMS = {
  // --- ground
  kitchen:   { f:0, name:'Kitchen',               x0:-18,  x1:-5.5, z0:-8, z1:0,  floor:'marbleFloor', wall:'whiteWall' },
  family:    { f:0, name:'Family dining',         x0:-5.5, x1:5,    z0:-8, z1:0,  floor:'marbleFloor', wall:'whiteWall' },
  formal:    { f:0, name:'Formal dining',         x0:5,    x1:18,   z0:-8, z1:0,  floor:'marbleFloor', wall:'whiteWall' },
  garage:    { f:0, name:'Garage',                x0:-18,  x1:-10,  z0:0,  z1:8,  floor:'concreteFloor', wall:'whiteWall' },
  pantry:    { f:0, name:'Pantry',                x0:-10,  x1:-5.5, z0:0,  z1:8,  floor:'marbleFloor', wall:'whiteWall' },
  foyer:     { f:0, name:'Entrance hall',         x0:-5.5, x1:3.5,  z0:0,  z1:8,  floor:'marbleFloor', wall:'whiteWall' },
  sidehall:  { f:0, name:'Side hall',             x0:3.5,  x1:7.5,  z0:0,  z1:3,  floor:'marbleFloor', wall:'whiteWall' },
  powder:    { f:0, name:'Powder room',           x0:3.5,  x1:7.5,  z0:3,  z1:8,  floor:'marbleBlackFloor', wall:'blackWall' },
  courtside: { f:0, name:'Courtside terrace',     x0:7.5,  x1:18,   z0:0,  z1:8,  floor:'paver', wall:'charcoal', outdoor:true, ceil:'soffit' },
  // --- second floor
  master:    { f:1, name:'Master bedroom',        x0:-18,  x1:-11,  z0:-8, z1:0,  floor:'oakDark', wall:'whiteWall' },
  dressing:  { f:1, name:'Dressing room',         x0:-18,  x1:-11,  z0:0,  z1:3.5,floor:'oakDark', wall:'whiteWall' },
  ensuite:   { f:1, name:'Master bathroom',       x0:-18,  x1:-11,  z0:3.5,z1:8,  floor:'marbleFloor', wall:'marbleTile' },
  bed2:      { f:1, name:'Bedroom two',           x0:-11,  x1:-5.5, z0:-8, z1:-2, floor:'oakDark', wall:'whiteWall' },
  bed3:      { f:1, name:'Bedroom three',         x0:-5.5, x1:0,    z0:-8, z1:-2, floor:'oakDark', wall:'whiteWall' },
  bed4:      { f:1, name:'Bedroom four',          x0:0,    x1:5.5,  z0:-8, z1:-2, floor:'oakDark', wall:'whiteWall' },
  guest:     { f:1, name:'Guest bedroom',         x0:5.5,  x1:11,   z0:-8, z1:-2, floor:'oakDark', wall:'whiteWall' },
  corridor:  { f:1, name:'Second-floor gallery',  x0:-11,  x1:11,   z0:-2, z1:0,  floor:'oakDark', wall:'whiteWall' },
  landing:   { f:1, name:'Landing',               x0:-5.5, x1:3.5,  z0:0,  z1:8,  floor:'oakDark', wall:'whiteWall',
               slabs:[[-5.5,3.5,0,1.2],[-2,3.5,1.2,3]] },              // the rest is open to the entrance hall below
  famBath:   { f:1, name:'Family bathroom',       x0:-11,  x1:-5.5, z0:0,  z1:8,  floor:'tileBlack', wall:'tileWhite' },
  bath2:     { f:1, name:'Shower room',           x0:3.5,  x1:7,    z0:0,  z1:8,  floor:'tileBlack', wall:'tileWhite' },
  guestBath: { f:1, name:'Guest bathroom',        x0:7,    x1:11,   z0:0,  z1:8,  floor:'marbleBlackFloor', wall:'tileWhite' },
  living:    { f:1, name:'Living room',           x0:11,   x1:18,   z0:-4.5,z1:8, floor:'oakDark', wall:'whiteWall' },
  balcony:   { f:1, name:'Garden balcony',        x0:11,   x1:18,   z0:-8, z1:-4.5, floor:'deck', wall:'charcoal', outdoor:true, ceil:'soffit' },
  // --- top floor
  gym:       { f:2, name:'Gym',                   x0:-14,  x1:-5.5, z0:-8, z1:8,  floor:'gymRubber', wall:'whiteWall' },
  roofdeck:  { f:2, name:'Roof terrace',          x0:-18,  x1:-14,  z0:-8, z1:8,  floor:'deck', wall:'charcoal', outdoor:true, ceil:null },
  lounge:    { f:2, name:'Sky lounge',            x0:-5.5, x1:3.5,  z0:-8, z1:0,  floor:'oakGrey', wall:'whiteWall' },
  topstair:  { f:2, name:'Top landing',           x0:-5.5, x1:3.5,  z0:0,  z1:8,  floor:'oakGrey', wall:'whiteWall',
               slabs:[[-5.5,3.5,0,1.2],[-2,3.5,1.2,8]] },
  games:     { f:2, name:'Games room',            x0:3.5,  x1:18,   z0:-8, z1:8,  floor:'oakGrey', wall:'whiteWall' },
};
export const floorY = f => f * FLOOR_H;

// Walls. a:'x' = wall runs along X at z=c ; a:'z' = wall runs along Z at x=c. from..to along the run.
// neg/pos = finish on the lower/higher coordinate side. t = thickness.
// holes: at = centre along the run, w, h = head height, sill, k: 'door' | 'open' | 'win' | 'slide'
// g:true = full-height glass curtain wall.
const EXT = 0.3, INT = 0.15;
export const WALLS = [
  // ===== ground: outside
  { f:0,a:'x',c:-8,from:-18,to:18,g:true,holes:[{at:-8.25,w:2.2,k:'slide'},{at:0,w:3.2,k:'slide'},{at:11.5,w:3,k:'slide'}] },
  { f:0,a:'z',c:-18,from:-8,to:-5,g:true },
  { f:0,a:'z',c:-18,from:-5,to:8,t:EXT,neg:'charcoal',pos:'whiteWall' },
  { f:0,a:'z',c:18,from:-8,to:0,g:true },
  { f:0,a:'x',c:0,from:7.5,to:18,g:true,holes:[{at:13,w:3,k:'slide'}] },
  { f:0,a:'z',c:7.5,from:0,to:3,g:true,holes:[{at:1.5,w:1.4,k:'slide'}] },
  { f:0,a:'z',c:7.5,from:3,to:8,t:EXT,neg:'blackWall',pos:'charcoal' },
  { f:0,a:'x',c:8,from:-18,to:-10,t:EXT,neg:'whiteWall',pos:'charcoal',holes:[{at:-14,w:6.2,h:2.7,k:'garage'}] },
  { f:0,a:'x',c:8,from:-10,to:-5.5,t:EXT,neg:'whiteWall',pos:'charcoal',holes:[{at:-7.75,w:2.4,h:3,sill:2.1,k:'win'}] },
  { f:0,a:'x',c:8,from:-5.5,to:3.5,g:true,tall:7.6,holes:[{at:1,w:1.6,h:3,k:'entrance'}] },
  { f:0,a:'x',c:8,from:3.5,to:7.5,t:EXT,neg:'blackWall',pos:'charcoal',holes:[{at:5.5,w:2.4,h:3.1,sill:2.3,k:'win',frost:true}] },
  // ===== ground: inside
  { f:0,a:'x',c:0,from:-18,to:-10,t:INT,neg:'whiteWall',pos:'whiteWall' },
  { f:0,a:'x',c:0,from:-10,to:-5.5,t:INT,neg:'whiteWall',pos:'whiteWall',holes:[{at:-7.75,w:.95,k:'door'}] },
  { f:0,a:'z',c:-10,from:0,to:8,t:INT,neg:'whiteWall',pos:'whiteWall',holes:[{at:6.5,w:.95,k:'door'}] },
  { f:0,a:'z',c:-5.5,from:0,to:8,t:INT,neg:'whiteWall',pos:'whiteWall' },
  { f:0,a:'z',c:5,from:-8,to:0,t:INT,neg:'blackWall',pos:'blackWall',holes:[{at:-7.05,w:1.8,h:3.6,k:'open'},{at:-1,w:1.7,h:3.6,k:'open'}] },
  { f:0,a:'x',c:0,from:3.5,to:7.5,t:INT,neg:'whiteWall',pos:'whiteWall',holes:[{at:6.4,w:1.6,h:2.7,k:'open'}] },
  { f:0,a:'z',c:3.5,from:3,to:8,t:INT,neg:'whiteWall',pos:'blackWall' },
  { f:0,a:'x',c:3,from:3.5,to:7.5,t:INT,neg:'whiteWall',pos:'blackWall',holes:[{at:5.5,w:.95,k:'door'}] },
  // ===== second: outside
  { f:1,a:'x',c:-8,from:-18,to:11,g:true },
  { f:1,a:'x',c:-4.5,from:11,to:18,g:true,holes:[{at:14.5,w:2.4,k:'slide'}] },
  { f:1,a:'z',c:11,from:-8,to:-4.5,t:EXT,neg:'whiteWall',pos:'charcoal' },
  { f:1,a:'z',c:-18,from:-8,to:-3,g:true },
  { f:1,a:'z',c:-18,from:-3,to:8,t:EXT,neg:'charcoal',pos:'whiteWall',posAt:[[3.5,8,'marbleTile']] },
  { f:1,a:'z',c:18,from:-4.5,to:6,g:true },
  { f:1,a:'z',c:18,from:6,to:8,t:EXT,neg:'whiteWall',pos:'charcoal' },
  { f:1,a:'x',c:8,from:-18,to:-11,t:EXT,neg:'marbleTile',pos:'charcoal',holes:[{at:-14.5,w:3,h:2.8,sill:.9,k:'win',frost:true}] },
  { f:1,a:'x',c:8,from:-11,to:-5.5,t:EXT,neg:'tileWhite',pos:'charcoal',holes:[{at:-8.25,w:2.4,h:2.8,sill:1.2,k:'win',frost:true}] },
  { f:1,a:'x',c:8,from:3.5,to:7,t:EXT,neg:'tileWhite',pos:'charcoal',holes:[{at:5.25,w:1.6,h:2.8,sill:1.2,k:'win',frost:true}] },
  { f:1,a:'x',c:8,from:7,to:11,t:EXT,neg:'tileWhite',pos:'charcoal',holes:[{at:9,w:1.6,h:2.8,sill:1.2,k:'win',frost:true}] },
  { f:1,a:'x',c:8,from:11,to:18,t:EXT,neg:'whiteWall',pos:'charcoal',holes:[{at:14.5,w:4,h:3,sill:.6,k:'win'}] },
  // ===== second: inside
  { f:1,a:'x',c:0,from:-18,to:-11,t:INT,neg:'whiteWall',pos:'whiteWall',holes:[{at:-17,w:.95,k:'door'}] },
  { f:1,a:'x',c:3.5,from:-18,to:-11,t:INT,neg:'whiteWall',pos:'marbleTile',holes:[{at:-14.5,w:.95,k:'door'}] },
  { f:1,a:'z',c:-11,from:-8,to:0,t:INT,neg:'whiteWall',pos:'whiteWall',holes:[{at:-1,w:.95,k:'door'}] },
  { f:1,a:'z',c:-11,from:0,to:8,t:INT,neg:'whiteWall',pos:'tileWhite',negAt:[[3.5,8,'marbleTile']] },
  { f:1,a:'x',c:-2,from:-11,to:11,t:INT,neg:'whiteWall',pos:'whiteWall',
    holes:[{at:-6.3,w:.95,k:'door'},{at:-.8,w:.95,k:'door'},{at:4.7,w:.95,k:'door'},{at:10.2,w:.95,k:'door'}] },
  { f:1,a:'z',c:-5.5,from:-8,to:-2,t:INT,neg:'whiteWall',pos:'whiteWall' },
  { f:1,a:'z',c:0,from:-8,to:-2,t:INT,neg:'whiteWall',pos:'whiteWall' },
  { f:1,a:'z',c:5.5,from:-8,to:-2,t:INT,neg:'whiteWall',pos:'whiteWall' },
  { f:1,a:'z',c:11,from:-4.5,to:8,t:INT,neg:'whiteWall',pos:'whiteWall',negAt:[[0,8,'tileWhite']],holes:[{at:-1,w:1.7,h:2.8,k:'open'}] },
  { f:1,a:'x',c:0,from:-11,to:-5.5,t:INT,neg:'whiteWall',pos:'tileWhite',holes:[{at:-8.25,w:.95,k:'door'}] },
  { f:1,a:'x',c:0,from:3.5,to:11,t:INT,neg:'whiteWall',pos:'tileWhite',holes:[{at:5.25,w:.95,k:'door'},{at:9,w:.95,k:'door'}] },
  { f:1,a:'z',c:-5.5,from:0,to:8,t:INT,neg:'tileWhite',pos:'whiteWall' },
  { f:1,a:'z',c:3.5,from:0,to:8,t:INT,neg:'whiteWall',pos:'tileWhite' },
  { f:1,a:'z',c:7,from:0,to:8,t:INT,neg:'tileWhite',pos:'tileWhite' },
  // ===== top: outside
  { f:2,a:'x',c:-8,from:-14,to:18,g:true },
  { f:2,a:'z',c:-14,from:-8,to:2,g:true,holes:[{at:-4,w:2.4,k:'slide'}] },
  { f:2,a:'z',c:-14,from:2,to:8,t:EXT,neg:'charcoal',pos:'whiteWall' },
  { f:2,a:'z',c:18,from:-8,to:2,g:true },
  { f:2,a:'z',c:18,from:2,to:8,t:EXT,neg:'blackWall',pos:'charcoal' },
  { f:2,a:'x',c:8,from:-14,to:-5.5,t:EXT,neg:'whiteWall',pos:'charcoal',holes:[{at:-9.75,w:5,h:3,sill:2,k:'win'}] },
  { f:2,a:'x',c:8,from:-5.5,to:3.5,g:true },
  { f:2,a:'x',c:8,from:3.5,to:18,t:EXT,neg:'whiteWall',pos:'charcoal',holes:[{at:7,w:4,h:3,sill:1.1,k:'win'},{at:13.5,w:5,h:3,sill:2.1,k:'win'}] },
  // ===== top: inside
  { f:2,a:'z',c:-5.5,from:-8,to:8,t:INT,neg:'whiteWall',pos:'whiteWall',holes:[{at:-1.2,w:.95,k:'door'}] },
  { f:2,a:'z',c:3.5,from:-8,to:8,t:INT,neg:'whiteWall',pos:'whiteWall',holes:[{at:-1.5,w:2.4,h:2.9,k:'open'}] },
];

// Stairs: two identical U-shaped stacks (0->4 and 4->8).
// West flight rises toward +Z, half landing, east flight returns toward -Z.
export const STAIR = { xW0:-5.4, xW1:-3.75, xE0:-3.7, xE1:-2.05, z0:1.2, z1:4.56, land:6.2 };

// Glass balustrades [f, x0,z0,x1,z1]
export const RAILS = [
  [1,-2,1.25,-2,3],[1,-2,3,3.42,3],
  [2,-2,1.25,-2,7.85],[2,-5.4,1.2,-3.75,1.2],
  [1,11.1,-7.95,18,-7.95],[1,17.95,-7.95,17.95,-4.6],
  [2,-17.95,-7.95,-14.1,-7.95],[2,-17.95,-7.95,-17.95,7.95],[2,-17.95,7.95,-14.1,7.95],
];

export function roomAt(x, y, z) {
  const f = y > 7.6 ? 2 : y > 3.6 ? 1 : 0;
  if (y < -1 || y > 12) return null;
  for (const k in ROOMS) { const r = ROOMS[k];
    if (r.f === f && x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1) return k; }
  return null;
}
