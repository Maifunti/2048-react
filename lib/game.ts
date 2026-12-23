export type Cell = number | null;
export type Direction = "up" | "down" | "left" | "right";
export type Status = "playing" | "victory" | "defeat";
export type GameState = { board: Cell[]; status: Status; history: Cell[][] };

type Random = () => number;

function slide(board: Cell[], direction: Direction): Cell[] {
  const result = board.slice();
  for (let line = 0; line < 4; line++) {
    const indices = Array.from({ length: 4 }, (_, offset) => {
      switch (direction) {
        case "left": return line * 4 + offset;
        case "right": return line * 4 + 3 - offset;
        case "up": return offset * 4 + line;
        case "down": return (3 - offset) * 4 + line;
      }
    });
    const values = indices.map((index) => board[index]).filter((value): value is number => value !== null);
    const merged: number[] = [];
    for (let i = 0; i < values.length; i++) {
      if (values[i] === values[i + 1]) {
        merged.push(values[i] * 2);
        i++;
      } else merged.push(values[i]);
    }
    indices.forEach((index, i) => { result[index] = merged[i] ?? null; });
  }
  return result;
}

export function getStatus(board: Cell[]): Status {
  if (board.includes(2048)) return "victory";
  return (["up", "down", "left", "right"] as Direction[]).some((direction) =>
    slide(board, direction).some((cell, index) => cell !== board[index]),
  ) ? "playing" : "defeat";
}

function generate(board: Cell[], random: Random): Cell[] {
  const empty = board.map((cell, index) => cell === null ? index : -1).filter((index) => index >= 0);
  if (!empty.length) return board;
  const result = board.slice();
  result[empty[Math.floor(random() * empty.length)]] = random() < 0.5 ? 2 : 4;
  return result;
}

export function newGame(random: Random = Math.random): GameState {
  let board: Cell[] = Array(16).fill(null);
  const count = 1 + Math.floor(random() * 16);
  for (let i = 0; i < count; i++) board = generate(board, random);
  return { board, status: getStatus(board), history: [] };
}

export function move(state: GameState, direction: Direction, random: Random = Math.random): GameState {
  const shifted = slide(state.board, direction);
  if (shifted.every((cell, index) => cell === state.board[index])) return state;
  const board = generate(shifted, random);
  return { board, status: getStatus(board), history: [...state.history, state.board.slice()] };
}

export function undo(state: GameState): GameState {
  if (!state.history.length) return state;
  const board = state.history[state.history.length - 1].slice();
  return { board, status: getStatus(board), history: state.history.slice(0, -1) };
}