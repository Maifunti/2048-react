import { useState } from "react";
import Game from "../components/Game";
import { newGame } from "../lib/game";

export default function App() {
  const [initialState] = useState(newGame);
  return <Game initialState={initialState} />;
}