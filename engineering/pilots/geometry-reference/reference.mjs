// The reference body, worked out by hand. No number here comes from the code that measures.
//
// Survey frame: metres, east, north, up. One straight trench, 10 m long, with a flat bottom:
//
//   section, seen from A towards B          The centreline runs over the middle of the bottom from
//                                           A (2, 3) to B (8, 11): 6 east and 8 north, a 3-4-5 triangle,
//   20.0  \‾‾‾‾‾‾‾‾‾|   top 2.5 wide        so its length is exactly 10.
//          \        |                       One step to the left of the line is (-0.8, 0.6).
//   18.5    \_______|   bottom 1.0 wide     Bottom edges: 0.5 to each side. Top edges: 2.0 left, 0.5 right.
//
// The two sides differ on purpose, and so do east and north: every flipped or swapped axis moves a corner.
export const REFERENCE = {
  line: [[2, 3], [8, 11]],
  outline: [[2.4, 2.7], [8.4, 10.7], [6.4, 12.2], [0.4, 4.2]], // the top edge in plan, a rectangle of 10 by 2.5
  solid: [
    [2.4, 2.7, 20], [8.4, 10.7, 20], [6.4, 12.2, 20], [0.4, 4.2, 20],             // top
    [2.4, 2.7, 18.5], [8.4, 10.7, 18.5], [7.6, 11.3, 18.5], [1.6, 3.3, 18.5],     // bottom
  ],
  section: [[-2, 20], [0.5, 20], [0.5, 18.5], [-0.5, 18.5]], // to the right of the centreline, level
  length: 10,
  area: 25,       // 10 x 2.5
  sectionArea: 2.625, // (2.5 + 1.0) / 2 x 1.5
  volume: 26.25,  // (2.5 + 1.0) / 2 = 1.75; 1.75 x 1.5 deep = 2.625; 2.625 x 10 long
};

/** How far a source may be off: positions and lengths in metres, area in square metres, volume in cubic metres. */
export const TOLERANCE = {length: 0.001, area: 0.01, volume: 0.01};
