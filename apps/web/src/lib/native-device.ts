"use client";

import { isNative } from "./native";

type Listener = { remove: () => Promise<void> };

export interface DevicePlugin {
  sync(options: { state: string; snapshot?: string }): Promise<void>;
  pull(): Promise<{ pending: string; backgroundChanged: boolean; pinnedBaseline: string }>;
  acknowledge(options: { pending: string }): Promise<void>;
  takeAction(): Promise<{ action?: string }>;
  saveShareImage(options: { data: string }): Promise<{ uri: string }>;
  addListener(event: "action", listener: () => void): Promise<Listener>;
}

let plugin: Promise<DevicePlugin | null> | null = null;

export function devicePlugin(): Promise<DevicePlugin | null> {
  if (typeof window === "undefined" || !isNative()) return Promise.resolve(null);
  if (!plugin) {
    plugin = import("@capacitor/core")
      .then(({ Capacitor, registerPlugin }) => {
        if (!Capacitor.isPluginAvailable("UpiDownDevice")) return null;
        const p = registerPlugin<DevicePlugin>("UpiDownDevice");
        // Capacitor proxies treat every property, including "then", as a plugin method.
        const safe: DevicePlugin = {
          sync: (o) => p.sync(o),
          pull: () => p.pull(),
          acknowledge: (o) => p.acknowledge(o),
          takeAction: () => p.takeAction(),
          saveShareImage: (o) => p.saveShareImage(o),
          addListener: (event, listener) => p.addListener(event, listener),
        };
        return safe;
      })
      .catch(() => null);
  }
  return plugin;
}

export function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(31, h) + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 2_000_000_000;
}
