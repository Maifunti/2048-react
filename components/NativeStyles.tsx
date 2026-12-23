"use client";

import { useServerInsertedHTML } from "next/navigation";
import { AppRegistry } from "react-native";

AppRegistry.registerComponent("Game", () => () => null);

export default function NativeStyles({ children }: { children: React.ReactNode }) {
  useServerInsertedHTML(() => {
    const registry = AppRegistry as typeof AppRegistry & { getApplication: (name: string) => { getStyleElement: () => React.ReactElement } };
    const application = registry.getApplication("Game");
    return application.getStyleElement();
  });
  return children;
}