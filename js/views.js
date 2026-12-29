// Where each "Rooms" button puts you: x, floor height, z, yaw (0 = north, toward the towers), pitch. Degrees.
export const PLACES = [
  ['Outside', [
    ['Arrival path', 3, 0, 31, 8, 7], ['Pool terrace', 0, 0, -10, 0, 6], ['House from the garden', -6, 0, -30, 192, 6], ['Sports court', 36, 0, 14, 35, -2], ['Courtside terrace', 9.6, 0, 6.5, -50, -4],
  ]],
  ['Ground floor', [
    ['Entrance hall', 1, 0, 7, 8, 6], ['Kitchen', -7, 0, -1.2, 65, -7], ['Family dining', 3.8, 0, -1, 42, -6], ['Formal dining', 8.8, 0, -1.75, -50, -8], ['Powder room', 5, 0, 3.7, -150, -12], ['Pantry', -7.7, 0, 1, 180, -5], ['Garage', -10.8, 0, 6.6, 70, -8],
  ]],
  ['Second floor', [
    ['Living room', 16.63, 4, -3.3, 140, -7], ['Garden balcony', 14.5, 4, -5, 20, -8], ['Master bedroom', -12.21, 4, -6.99, 135, -8], ['Dressing room', -14.99, 4, 3.05, -25, -10], ['Master bathroom', -14.5, 4, 4, 180, -14],
    ['Bedroom two', -6.2, 4, -2.7, 50, -7], ['Bedroom three', -.7, 4, -2.7, 50, -7], ['Bedroom four', 4.8, 4, -2.7, 50, -7], ['Guest bedroom', 10.3, 4, -2.7, 50, -7],
    ['Family bathroom', -8.25, 4, .9, 180, -8], ['Shower room', 5.25, 4, .9, 180, -8], ['Guest bathroom', 9, 4, .9, 180, -8], ['Gallery', 9.6, 4, -1, 90, -2],
  ]],
  ['Top floor', [
    ['Gym', -6.4, 8, .2, 35, -8], ['Sky lounge', 2.6, 8, -.6, 40, -6], ['Games room', 4.6, 8, 6.8, -48, -8], ['Reading landing', -1.2, 8, .6, 200, -5], ['Roof terrace', -15.66, 8, 6.14, 8, 2],
  ]],
];
