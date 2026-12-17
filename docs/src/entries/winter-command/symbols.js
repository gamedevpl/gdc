// Silhouettes share the same 48-unit drawing space on the map and rail.
const line = (d, w = 2.7) =>
  '<path d="' +
  d +
  '" stroke="currentColor" stroke-width="' +
  w +
  '" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
const fill = (d, alpha = 1) => '<path d="' + d + '" fill="currentColor" opacity="' + alpha + '"/>';
const disc = (x, y, r, stroke = 0) =>
  '<circle cx="' +
  x +
  '" cy="' +
  y +
  '" r="' +
  r +
  '" ' +
  (stroke ? 'stroke="currentColor" fill="none" stroke-width="' + stroke + '"' : 'fill="currentColor"') +
  "/>";
const fir = (x, y, h) =>
  fill(
    "M" +
      x +
      " " +
      y +
      "l-" +
      h * 0.24 +
      " " +
      h * 0.55 +
      "h" +
      h * 0.12 +
      "l-" +
      h * 0.19 +
      " " +
      h * 0.39 +
      "h" +
      h * 0.62 +
      "l-" +
      h * 0.19 +
      " -" +
      h * 0.39 +
      "h" +
      h * 0.12 +
      "Z",
    0.8,
  );
const wheel = (x, y) => disc(x, y, 5, 3) + disc(x, y, 1.8);
const shell = (x, y, s) =>
  '<g transform="translate(' +
  x +
  " " +
  y +
  ") scale(" +
  s +
  ')">' +
  fill("M0 0Q5 5 5 12V28H-5V12Q-5 5 0 0M-5 30H5V34H-5Z") +
  '<path fill="#13252b" d="M-5 10H5V12H-5Z"/></g>';
const symbols = {
  A:
    fir(10, 9, 17) +
    fir(17, 4, 22) +
    fir(39, 7, 17) +
    fill("M1 24H16L21 34H27L33 24H47V29H36L30 39H17L12 29H1Z") +
    line("M3 32H10L15 41H33L38 32H45M4 19H20L24 25L29 19H44", 2) +
    line("M19 11L31 16M30 11L19 16", 2),
  B:
    fir(8, 11, 15) +
    fir(39, 4, 21) +
    fill(
      "M21 5H23L20 22L2 28V25L17 20ZM25 5H27L30 20L46 25V28L27 22ZM2 31L18 26L12 42H5L13 31L2 34ZM46 31L30 26L36 42H43L35 31L46 34Z",
    ) +
    line("M24 13V16M24 24V28M24 35V41", 2) +
    line("M12 12V21M8 13H16L18 15H8", 1.8),
  C:
    fir(41, 10, 19) +
    fill(
      "M19 20V12L24 3L29 12V18H25V14H23V18ZM4 28L15 17L25 27H21L15 21L8 28ZM6 29L15 24L21 29V38H17V31H13V38H6ZM24 29L32 20L44 29V37H39V31H35V37H24ZM20 19H33L26 26Z",
    ) +
    line("M3 41H45M29 19L34 16L45 25", 2.4),
  shield: line("M24 4L40 10V22Q40 35 24 44Q8 35 8 22V10Z", 3.3) + fill("M24 10L35 14V22Q34 32 24 38Z", 0.66),
  push: fill("M21 5H30L14 24L30 43H21L5 24ZM37 5H46L30 24L46 43H37L21 24Z"),
  retreat: line("M5 36V12M13 25H39M29 13L41 25L29 37", 4),
  gun:
    fill(
      "M3 6L10 9L9 11L24 19L26 17L36 22L33 27L24 23L23 22L7 14L6 16L1 13ZM13 23L19 17L33 25L30 29H20L19 25ZM29 30L34 29L44 37H47V40H39Z",
    ) +
    wheel(21, 34) +
    line("M7 39H13M29 39H36M5 9L8 11", 2),
  salvo1: shell(24, 7, 1),
  salvo3: shell(12, 12, 0.8) + shell(24, 6, 1) + shell(36, 12, 0.8),
  salvo6: [9, 19, 29, 39].map((x) => shell(x, 18, 0.68)).join("") + shell(19, 3, 0.68) + shell(29, 3, 0.68),
  target: disc(24, 24, 14, 2.4) + disc(24, 24, 3) + line("M24 2V15M2 24H15M24 33V46M33 24H46", 3),
  fire:
    fill("M3 39L12 31L4 22L17 26L20 11L26 25L39 18L34 29L46 37L31 35L24 43L18 35Z") +
    line("M7 6L13 16M34 4L28 16M43 8L37 15", 3),
  truck: fill("M2 24L9 13H17V27H21V12H45V31H2ZM7 23H14V17H11Z") + wheel(12, 34) + wheel(35, 34) + line("M26 8H40", 2),
  line:
    disc(24, 16, 7) +
    fill("M12 36Q12 25 24 25Q36 25 36 36V39H12ZM2 36Q2 26 12 26L8 36ZM46 36Q46 26 36 26L40 36Z") +
    disc(9, 19, 5) +
    disc(39, 19, 5),
  support: fill("M1 17H20V14H37V18L46 21V26L36 23H32V30H25V23H19V21H1Z") + line("M15 22L9 37M15 22L21 37M4 15V20", 3),
  timer: disc(24, 27, 15, 3) + line("M20 5H28M24 5V11M24 18V27L30 31M37 15L40 11", 3),
  loss: line("M7 15L7 32L24 42L41 32L41 15L24 6Z", 2) + fill("M20 13H28V20H35V28H28V35H20V28H13V20H20Z"),
  map: line("M4 11L17 5L31 11L44 5V37L31 43L17 37L4 43ZM17 6V37M31 11V42", 2.8) + fill("M18 7L30 12V41L18 36Z", 0.4),
  drone:
    line("M9 10L38 37M9 37L38 10", 4) +
    disc(10, 10, 7, 2.5) +
    disc(38, 10, 7, 2.5) +
    disc(10, 38, 7, 2.5) +
    disc(38, 38, 7, 2.5) +
    fill("M18 15H30V31H18Z"),
  plus: line("M24 9V39M9 24H39", 3.6),
  minus: line("M9 24H39", 3.6),
  close: line("M11 11L37 37M37 11L11 37", 3.3),
  pause: fill("M10 7H20V41H10ZM28 7H38V41H28Z"),
  play: fill("M12 6L41 24L12 42Z"),
  speed: fill("M4 9L23 24L4 39ZM24 9L43 24L24 39Z"),
  help: disc(24, 24, 18, 3) + line("M17 18C17 8 34 10 31 19C30 23 24 22 24 28", 3.3) + disc(24, 34, 2.1),
  reset: line("M7 19A17 17 0 1 1 8 32M6 6V20H20", 3.5),
  sound: fill("M4 17H13L24 8V40L13 31H4Z") + line("M30 15Q39 24 30 33M36 8Q52 24 36 40", 3),
  mute: fill("M4 17H13L24 8V40L13 31H4Z") + line("M31 18L43 30M43 18L31 30", 3),
  grid: fill("M5 5H21V21H5ZM27 5H43V21H27ZM5 27H21V43H5ZM27 27H43V43H27Z"),
};
export const icon = (name) => '<svg aria-hidden="true" viewBox="0 0 48 48">' + symbols[name] + "</svg>";
