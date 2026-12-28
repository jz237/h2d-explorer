import type { Category } from "../data/components";
import type { PrintModel, PrintKind, PrintCamera } from "../data/printGallery";
export const modes = [
  "Standard",
  "Exploded",
  "Toolhead",
  "Motion",
  "Filament",
  "Heat map",
  "Airflow",
  "Electronics",
  "Maintenance",
  "Print demo",
  "Dual nozzle",
] as const;
export type Mode = (typeof modes)[number];
export const views = [
  "Perspective",
  "Front",
  "Rear",
  "Left",
  "Right",
  "Top",
  "Interior",
] as const;
export type View = (typeof views)[number];
export const backdropNames = ["Graphite", "Daylight"] as const;
export type Backdrop = (typeof backdropNames)[number];
export const qualities = ["Auto", "Balanced", "High"] as const;
export interface ViewerState {
  backdrop: Backdrop;
  guides: boolean;
  doorOpen: boolean;
  printModel: PrintModel;
  printLayers: PrintKind[];
  printCamera: PrintCamera;
  printSeek: number;
  printKey: number;
  tourFocus: string[];
  quality: (typeof qualities)[number];
  explosion: number;
  mode: Mode;
  selected: string | null;
  hidden: string[];
  ghost: string[];
  isolate: string[];
  labels: boolean;
  labelCategory: Category | "All";
  view: View;
  cameraKey: number;
  section: "Off" | "X" | "Y" | "Z";
  sectionPosition: number;
  showAMS: boolean;
  running: boolean;
  speed: number;
  nozzle: "Left" | "Right";
  reducedMotion: boolean;
}
// `?quality=high` lets a link or a test choose the renderer up front.
const asked = new URLSearchParams(location.search).get("quality")?.toLowerCase();
export const initialViewer: ViewerState = {
  printModel: "lantern",
  printLayers: ["walls", "infill", "supports"],
  printCamera: "Overview",
  printSeek: 0,
  printKey: 0,
  tourFocus: [],
  quality: qualities.find((q) => q.toLowerCase() === asked) ?? "Auto",
  backdrop: "Graphite",
  guides: true,
  doorOpen: false,
  explosion: 0,
  mode: "Standard",
  selected: null,
  hidden: [],
  ghost: [],
  isolate: [],
  labels: true,
  labelCategory: "All",
  view: "Perspective",
  cameraKey: 0,
  section: "Off",
  sectionPosition: 0,
  showAMS: false,
  running: false,
  speed: 1,
  nozzle: "Left",
  reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
};
