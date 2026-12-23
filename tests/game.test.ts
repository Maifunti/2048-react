import assert from "node:assert/strict";
import test from "node:test";
import { getStatus, move, newGame, undo, type Cell, type Direction, type GameState } from "../lib/game.ts";

const state = (board: Cell[]): GameState => ({ board, status: getStatus(board), history: [] });
const fixed = () => 0;

test("initializes between one and sixteen tiles with equal value choices", () => {
  assert.equal(newGame(fixed).board.filter(Boolean).length, 1);
  const full = newGame(() => 0.999);
  assert.equal(full.board.filter((cell) => cell === 4).length, 16);
});

test("merges in movement order and generates one tile", () => {
  const board = [2, 2, 2, 2, ...Array(12).fill(null)];
  const result = move(state(board), "left", fixed);
  assert.deepEqual(result.board.slice(0, 4), [4, 4, 2, null]);
  assert.deepEqual(undo(result).board, board);
});

test("moves in every direction", () => {
  const cases: [Direction, number, number][] = [["left", 1, 0], ["right", 0, 3], ["up", 4, 0], ["down", 0, 12]];
  for (const [direction, from, to] of cases) {
    const board = Array(16).fill(null); board[from] = 4;
    assert.equal(move(state(board), direction, fixed).board[to], 4);
  }
});

test("no-op does not generate or add history", () => {
  const board = [2, ...Array(15).fill(null)];
  const original = state(board);
  assert.equal(move(original, "left", fixed), original);
  assert.equal(undo(original), original);
});

test("detects victory and defeat", () => {
  assert.equal(getStatus([2048, ...Array(15).fill(null)]), "victory");
  assert.equal(getStatus([2,4,2,4,4,2,4,2,2,4,2,4,4,2,4,2]), "defeat");
  assert.equal(getStatus([2,2,2,4,4,2,4,2,2,4,2,4,4,2,4,2]), "playing");
});