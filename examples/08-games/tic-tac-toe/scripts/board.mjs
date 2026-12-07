export const winningLines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
];

export function readBoard(board) {
  return Array.from({ length: 9 }, (_, cell) => Math.floor(board / 3 ** cell) % 3);
}

export function nextBoard(state, cell) {
  const board = state.board + state.turn * 3 ** cell;
  const marks = readBoard(board);
  const moves = state.moves + 1;
  const win = winningLines.some(line => line.every(index => marks[index] === state.turn));
  return { ...state, board, moves, turn: 3 - state.turn, result: win ? state.turn : moves === 9 ? 3 : 0 };
}
