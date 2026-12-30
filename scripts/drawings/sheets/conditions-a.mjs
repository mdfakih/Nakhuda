/** Condition diagrams, first four: rain, west sun, looms, creek. 480 x 300, transparent. */
import { B, blockOf, dotted, ground, idea, metres, solid } from '../lib/card.mjs';
import { person } from '../lib/scenery.mjs';
import { INK, MAGENTA, PALE, SHOAL, WHITE } from '../lib/sheet.mjs';

const rain = {
  title: 'Rain falls on a sloping roof with a deep overhang and stays off the wall',
  draw(board) {
    const roofTop = (x) => 96 - (x - 150) * 0.213;
    // Rain at a slant. The overhang keeps a dry wedge in front of the wall.
    for (let i = 0; i < 46; i++) {
      const odd = i > 22;
      for (let k = 0; k < 9; k++) {
        const [px, py] = [(i % 23) * 21 - 40 + k * 9 + (odd ? 14 : 0), 14 + k * 27 + (odd ? 14 : 0) + ((i * 7) % 11)];
        const underRoof = px > 146 && py + 13 > roofTop(px) - 6;
        const dry = px > 150 + (py - 104) * 0.36 && py > 100;
        if (px > 14 && px < 440 && py + 13 < 236 && !underRoof && !dry) board.line(px, py, px + 4.5, py + 13, 2.2, { color: SHOAL });
      }
    }
    board.fill([[271, 80], [429, 46], [429, 214], [271, 214]], WHITE);
    board.fill([[150, 96], [438, 34.7], [438, 51], [156, 112]], INK);
    solid(board, 262, 74, 280, 128);
    solid(board, 262, 190, 280, 240);
    board.line(271, 128, 271, 190, B.line);
    solid(board, 420, 40, 438, 240);
    // Raised floor: a covered step outside, the room inside.
    solid(board, 196, 214, 262, 242, PALE);
    board.stroke([[262, 214], [196, 214], [196, 242]], B.line);
    solid(board, 280, 208, 420, 242);
    person(board, metres(352, 208, 52), 0, 0, { pose: 'stand', height: 1.7 });
    ground(board, 243, 16, 134);
    ground(board, 243, 170, 464);
    // Off the edge and into the drain.
    dotted(board, [[152, 118], [152, 238]], 6, SHOAL, 1.9);
    board.stroke([[135.3, 243], [135.3, 278], [168.7, 278], [168.7, 243]], B.line);
    solid(board, 137, 260, 167, 275, SHOAL);
    idea(board, [[372, 26], [214, 60]], { size: 16 });
    idea(board, [[118, 128], [118, 208]], { size: 16 });
  },
};

const sun = {
  title: 'Low western sun is stopped by a deep ledge and a louvred screen before it reaches the window',
  draw(board) {
    solid(board, 262, 76, 448, 244, PALE);
    solid(board, 244, 58, 458, 76);
    solid(board, 446, 76, 458, 262);
    solid(board, 244, 76, 262, 94);
    solid(board, 244, 192, 262, 262);
    solid(board, 244, 244, 458, 262);
    board.line(253, 94, 253, 192, B.line);
    ground(board, 262);
    // Ledge, then louvres hung from its edge. Each blade covers the gap above the next.
    board.fill([[244, 60], [146, 68], [146, 79], [244, 84]], INK);
    board.line(161, 78, 161, 214, B.line);
    for (let y = 90; y < 210; y += 17) board.fill([[149, y + 8], [171, y - 7], [174, y - 2.6], [152, y + 12.4]], INK);
    board.line(152, 214, 244, 214, B.heavy, { cap: 'butt' });
    // The sun is far away, so its rays run parallel: about twenty degrees above the horizon.
    board.circle(56, 60, 32, { fill: MAGENTA, weight: 0 });
    for (const [x, y] of [[96, 74], [80, 98], [64, 122], [48, 146]]) {
      const end = [143, y + (143 - x) * 0.364];
      idea(board, [[x, y], end], { size: 15 });
    }
    // Where the light would have fallen.
    for (const y of [112, 146]) board.stroke([[180, y], [180 + (238 - y) / 0.364 > 440 ? 440 : 180 + (238 - y) / 0.364, y + Math.min(260, (238 - y) / 0.364) * 0.364]], B.thin, { color: MAGENTA, dash: '3 7' });
    // A chair and a table in the shade.
    solid(board, 300, 196, 305, 244);
    solid(board, 300, 219, 327, 224);
    solid(board, 322, 219, 327, 244);
    solid(board, 338, 204, 392, 209);
    solid(board, 344, 209, 348, 244);
    solid(board, 382, 209, 386, 244);
    person(board, metres(420, 244, 50), 0, 0, { pose: 'stand', height: 1.64, face: -1 });
  },
};

const looms = {
  title: 'Loom vibration dies at a gap in the ground, and a thick wall stops the noise before the bedroom',
  draw(board) {
    // Weaving shed with north lights.
    const roof = [[22, 226], [22, 76], [84, 116], [84, 76], [146, 116], [146, 76], [208, 116], [208, 226]];
    board.stroke(roof, B.heavy, { fill: WHITE });
    for (const x of [22, 84, 146]) board.line(x, 84, x, 108, 3, { color: SHOAL });
    // A loom from the side: warp beam, the shed opened by two frames, cloth beam.
    solid(board, 50, 208, 178, 215);
    solid(board, 58, 160, 66, 212);
    solid(board, 162, 172, 170, 212);
    board.stroke([[62, 143], [107, 134], [146, 158], [166, 163]], 2);
    board.stroke([[62, 143], [125, 176], [146, 158]], 2);
    solid(board, 104, 122, 110, 198);
    solid(board, 122, 134, 128, 208);
    board.circle(62, 158, 15, { fill: SHOAL, weight: B.line });
    board.circle(166, 174, 11, { fill: SHOAL, weight: B.line });
    ground(board, 226, 16, 246);
    ground(board, 226, 272, 464);
    // Vibration spreads through the ground as far as the open joint.
    for (const [r, w] of [[34, 5], [62, 4], [92, 3], [124, 2.2]]) {
      const [near, far] = [Math.max(16, 114 - r * 0.987), 114 + r * 0.987].map((x) => `${x.toFixed(1)} ${(234 + r * 0.44 * Math.sqrt(1 - ((x - 114) / r) ** 2)).toFixed(1)}`);
      board.curve(`M${near}A${r} ${(r * 0.44).toFixed(1)} 0 0 0 ${far}`, w, { color: MAGENTA });
    }
    for (const x of [244.7, 273.3]) board.line(x, 226, x, 290, B.line);
    // Noise in the air reaches the thick wall.
    for (const [r, w] of [[20, 3], [36, 2.6], [52, 2.2]]) board.arc(206, 172, r, -38, 38, w, { color: MAGENTA });
    // House: thick wall and stair on the loud side, bed on the quiet one.
    solid(board, 300, 86, 446, 224, WHITE);
    solid(board, 284, 84, 312, 226);
    solid(board, 284, 72, 456, 86);
    solid(board, 446, 84, 456, 226);
    solid(board, 354, 86, 360, 226);
    const steps = Array.from({ length: 7 }, (_, i) => [[313 + i * 6, 224 - i * 10], [313 + i * 6, 214 - i * 10]]).flat();
    board.stroke([...steps, [354, 154]], B.line);
    solid(board, 368, 194, 440, 206, SHOAL);
    board.rect(368, 194, 72, 13, { weight: B.line });
    board.line(372, 207, 372, 222, B.line);
    board.line(436, 207, 436, 222, B.line);
    board.circle(379, 186, 7, { fill: INK, weight: 0 });
    board.curve('M387 194C394 178 418 180 436 194Z', 0, { fill: INK });
  },
};

const creek = {
  title: 'The floor is set above the highest flood, with steps up from the street',
  draw(board) {
    const land = [[14, 203], [28, 206], [56, 236], [100, 251], [146, 240], [184, 206], [198, 200], [464, 200]];
    // Flood level first, then the everyday creek, then the ground that holds both.
    board.fill([[14, 160], [464, 160], [464, 200], [198, 200], [184, 206], [146, 240], [100, 251], [56, 236], [28, 206], [14, 203]], PALE);
    board.fill([[41, 220], [56, 236], [100, 251], [146, 240], [168.4, 220]], SHOAL);
    const under = land.map(([x, y]) => [x, y + 27]).reverse();
    board.hatch([[...land, ...under]], { angle: 45, gap: 11, w: B.thin });
    board.stroke(land, B.ground);
    for (const [x, y, w] of [[62, 232, 30], [104, 237, 26]]) board.line(x, y, x + w, y, 2, { color: WHITE });
    board.line(14, 160, 464, 160, 3, { color: MAGENTA, dash: '14 8' });
    // Plinth and steps: nine risers.
    solid(board, 302, 138, 448, 202);
    for (let i = 0; i < 9; i++) solid(board, 218 + i * 10.5, 193.1 - i * 6.9, 304, 202);
    // House.
    board.fill([[314, 46], [374, 20], [436, 46], [436, 138], [314, 138]], WHITE);
    solid(board, 308, 48, 320, 76);
    board.line(314, 76, 314, 138, B.line);
    solid(board, 430, 48, 442, 138);
    board.fill([[276, 54], [374, 12], [472, 54], [472, 66], [374, 25], [276, 66]], INK);
    person(board, metres(354, 138, 37), 0, 0, { pose: 'robe', height: 1.62 });
    person(board, metres(392, 138, 37), 0, 0, { pose: 'stand', height: 1.12, face: -1 });
    // Height of the floor above the street.
    board.line(448, 138, 468, 138, B.line, { color: MAGENTA });
    idea(board, [[460, 196], [460, 140]], { size: 14 });
    // The creek still carries boats.
    board.curve('M50 206Q56 223 76 224L112 224Q134 223 144 201Q98 213 50 206Z', 0, { fill: INK });
    board.line(96, 210, 96, 138, B.line);
    board.curve('M64 196Q82 158 130 134Q122 172 94 201Z', B.line, { fill: WHITE });
  },
};

export const conditions = { rain, sun, looms, creek };
