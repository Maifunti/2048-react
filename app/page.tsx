import { connection } from "next/server";
import { newGame } from "@/lib/game";
import Game from "@/components/Game";

export default async function Home() {
  await connection();
  return <Game initialState={newGame()} />;
}
