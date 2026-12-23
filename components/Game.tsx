"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { move, newGame, undo, type Direction, type GameState } from "../lib/game";
import { createHintParser } from "../lib/hint-stream";

function Button({ label, action, disabled = false }: { label: string; action: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={action} style={[styles.button, disabled && styles.disabled]}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

export default function Game({ initialState }: { initialState: GameState }) {
  const [game, setGame] = useState(initialState);
  const [hint, setHint] = useState("");
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);
  const cancelHint = useCallback(() => {
    request.current?.abort();
    request.current = null;
    setLoading(false);
  }, []);
  const changeBoard = useCallback((update: (state: GameState) => GameState) => {
    cancelHint();
    setHint("");
    setGame(update);
  }, [cancelHint]);
  const play = useCallback((direction: Direction) => changeBoard((state) => move(state, direction)), [changeBoard]);

  useEffect(() => () => { request.current?.abort(); request.current = null; }, []);

  const getHint = async () => {
    cancelHint();
    const controller = new AbortController();
    request.current = controller;
    setHint("");
    setLoading(true);
    try {
      const base = Platform.OS === "web" ? "" : process.env.EXPO_PUBLIC_HINT_BASE_URL;
      if (base === undefined) throw new Error("Configure the hint server URL for this app.");
      const response = await fetch(`${base.replace(/\/$/, "")}/api/hint`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ board: game.board }), signal: controller.signal,
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(typeof error?.error === "string" ? error.error : "Unable to fetch a hint.");
      }
      const parser = createHintParser((text) => { if (request.current === controller) setHint(text); });
      if (response.body && typeof response.body.getReader === "function") {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          parser.push(decoder.decode(chunk.value, { stream: true }));
        }
        parser.push(decoder.decode());
      } else {
        parser.push(await response.text());
      }
      parser.finish();
    } catch (error) {
      if (request.current === controller && !controller.signal.aborted) setHint(error instanceof Error ? error.message : "Unable to fetch a hint.");
    } finally {
      if (request.current === controller) { request.current = null; setLoading(false); }
    }
  };

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const handler = (event: KeyboardEvent) => {
      const directions: Record<string, Direction> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
      if (directions[event.key]) { event.preventDefault(); play(directions[event.key]); }
      else if (event.key.toLowerCase() === "u") changeBoard(undo);
      else if (event.key.toLowerCase() === "n") changeBoard(() => newGame());
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [play, changeBoard]);


  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>2048</Text>
        <Text style={styles.description}>Join matching tiles to reach 2048.</Text>
        <Text accessibilityLiveRegion="polite" style={styles.status}>{game.status === "playing" ? "Use the arrow keys or controls to move." : game.status === "victory" ? "Victory! You reached 2048." : "No moves left. Try a new board."}</Text>
        <View style={styles.board} accessibilityLabel="Game board">
          {game.board.map((cell, index) => <View key={index} accessible accessibilityLabel={`Row ${Math.floor(index / 4) + 1}, column ${index % 4 + 1}: ${cell ?? "empty"}`} style={[styles.cell, cell !== null && styles.filled]}><Text style={styles.tileText}>{cell ?? ""}</Text></View>)}
        </View>
        <View style={styles.actions}><Button label="Undo" action={() => changeBoard(undo)} disabled={!game.history.length} /><Button label="New board" action={() => changeBoard(() => newGame())} /><Button label={loading ? "Cancel hint" : "AI hint"} action={loading ? cancelHint : getHint} /></View>
        {(loading || hint !== "") && <Text accessibilityLiveRegion="polite" style={styles.hint}>{loading && !hint ? "Getting a hint…" : hint}</Text>}
        <View style={styles.controls}>
          <View style={styles.controlRow}><Button label="Up" action={() => play("up")} /></View>
          <View style={styles.controlRow}><Button label="Left" action={() => play("left")} /><Button label="Down" action={() => play("down")} /><Button label="Right" action={() => play("right")} /></View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#faf8ef", padding: 20 },
  container: { width: "100%", maxWidth: 480 },
  title: { fontSize: 64, fontWeight: "800", color: "#776e65" },
  description: { fontSize: 17, color: "#776e65", marginBottom: 8 },
  status: { fontSize: 15, color: "#776e65", marginBottom: 16 },
  hint: { fontSize: 16, color: "#776e65", marginTop: 16 },
  board: { flexDirection: "row", flexWrap: "wrap", backgroundColor: "#bbada0", borderRadius: 8, padding: 5 },
  cell: { width: "25%", aspectRatio: 1, padding: 5, borderWidth: 5, borderColor: "#bbada0", borderRadius: 8, backgroundColor: "#cdc1b4", alignItems: "center", justifyContent: "center" },
  filled: { backgroundColor: "#eee4da" },
  tileText: { color: "#776e65", fontSize: 28, fontWeight: "bold" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 16 },
  controls: { alignItems: "center", marginTop: 16, gap: 8 },
  controlRow: { flexDirection: "row", gap: 8 },
  button: { backgroundColor: "#8f7a66", borderRadius: 6, minWidth: 76, minHeight: 44, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  disabled: { opacity: 0.45 },
});