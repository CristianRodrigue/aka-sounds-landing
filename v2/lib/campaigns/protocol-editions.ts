export const PROTOCOL_PRESET_GROUPS = [
  { name: "Kicks", count: 33 },
  { name: "Drums", count: 4 },
  { name: "Leads & Supersaws", count: 14 },
  { name: "Aggressive Basses", count: 10 },
  { name: "Screeches", count: 11 },
  { name: "FX", count: 10 },
] as const;

export const PROTOCOL_PRESET_COUNT = PROTOCOL_PRESET_GROUPS.reduce((total, group) => total + group.count, 0);
export const PROTOCOL_PRESET_DISPLAY_COUNT = "+80";
export const PROTOCOL_BONUS_PROJECT = "Slowtempo × Microwave";
export const PROTOCOL_ENDS_AT = "2026-12-31T23:59:00-05:00";
export const CHRISTMAS_PUBLIC_PERCENT = 30;
export const CHRISTMAS_RETURNING_PERCENT = 45;

export const protocolEditions = {
  preset: {
    name: "Serum 2 Preset Pack",
    slug: "hard-dance-protocol-serum-2-preset-pack",
    description: `${PROTOCOL_PRESET_DISPLAY_COUNT} Serum 2 presets, 11 MIDI files and 2 Xfer Clips. Includes no WAV samples.`,
    format: "SERUM 2",
    amount: 2999,
  },
  project: {
    name: "FL Studio Project",
    slug: "hard-dance-protocol-fl-studio-project",
    description: "The main editable Hard Dance Protocol FLP with 193 WAV assets. Saved in FL Studio 26.2.",
    format: "FL STUDIO",
    amount: 2499,
  },
  bundle: {
    name: "Complete Bundle",
    slug: "hard-dance-protocol-complete-bundle",
    description: "The full Serum 2 Preset Pack and the main FL Studio Project.",
    format: "SERUM 2 + FL STUDIO",
    amount: 4673,
  },
  free: {
    name: "Free Starter Pack",
    slug: "hard-dance-protocol-free-starter-pack",
    description: "8 Serum 2 presets and 20 WAV files at 44.1 kHz.",
    format: "SERUM 2 + WAV",
    amount: 0,
  },
} as const;

export type ProtocolEdition = keyof typeof protocolEditions;
