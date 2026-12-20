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
  thermal: line("M3 24Q24 -2 45 24Q24 50 3 24Z") + disc(24, 24, 9, 2) + fill("M24 15A9 9 0 0 1 24 33Z"),
  flak: line("M8 11Q10 30 31 25L8 11ZM17 18L31 5M24 7Q36 11 36 21M30 2Q42 6 43 18M20 26L14 34M21 27L27 34", 3)
    + fill("M3 34H45V39H3Z") + wheel(10, 40) + wheel(38, 40),
  tank: fill("M4 23H39L45 31H4ZM14 13H29L35 22H10Z") + line("M28 17H46M8 35H41L37 41H12ZM19 11V5", 3),
  jam: disc(24, 21, 4) + line("M18 42L24 25 30 42M15 12Q7 21 15 30M33 12Q41 21 33 30M9 6Q-3 21 9 36M39 6Q51 21 39 36"),
  screen: fill("M5 31Q-3 15 14 15C13 2 32 2 32 15Q49 12 44 29L33 33H10Z", 0.85) + line("M3 39H30M35 39H41"),
  dig: line("M3 39V28H45V39ZM8 28V18H40V28M16 28V39M32 28V39M24 18V28M14 11H34"),
  lastMinute: line("M4 8V20H16M5 20A18 18 0 1 1 8 34M25 14V25L34 30", 3.4),
  director: line("M4 16V6H14M34 6H44V16M4 32V42H14M34 42H44V32", 3) + fill("M18 14L34 24L18 34Z"),
  rockets:
    fill("M3 25L14 17 20 24 31 16 34 21 21 31H6Z M12 14L32 3 35 8 15 19Z M16 20L36 9 39 14 19 25Z") +
    line("M8 32H41L37 22H30M31 4L40 1M37 9L46 6", 3) +
    wheel(12, 37) +
    wheel(27, 37) +
    wheel(39, 37),
  heli:
    line("M8 9H43M28 9V17M3 17L9 25 21 26M20 38H41M27 33V38M35 32V38", 3) +
    disc(7, 22, 6, 2) +
    fill("M15 23L21 16H34L44 24Q49 32 37 32H22L15 27Z") +
    '<path d="M32 18H34L41 24H32Z" fill="#15242b"/>',
  fpv:
    disc(9, 10, 7, 2.6) +
    disc(39, 10, 7, 2.6) +
    disc(9, 38, 7, 2.6) +
    disc(39, 38, 7, 2.6) +
    line("M9 10L39 38M39 10L9 38", 4) +
    fill("M24 7L30 17V32L24 42 18 32V17Z"),
  air: fill("M2 25 18 19 21 5Q24 0 27 5L30 19 46 25 46 30 29 28 27 37 34 41 34 44 24 42 14 44 14 41 21 37 19 28 2 30Z"),
  undo: line("M17 7 5 19 17 31M6 19H29A11 11 0 1 1 29 41H21", 4),
  advance: fill("M5 19H26V9L45 24 26 39V29H5Z") + line("M5 11H17M5 37H17", 2),
  fallback: line("M7 15L17 24 7 33M20 15L30 24 20 33M39 10V38", 4),
  flank: line("M6 38V28Q6 16 19 16H39M30 7L40 16 30 25", 4),
  inspect: disc(20, 19, 13, 3.8) + line("M30 29L43 42", 5) + line("M14 19H26M20 13V25", 2.5),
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
export const icon = (name) => '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 48 48">' + symbols[name] + "</svg>";
