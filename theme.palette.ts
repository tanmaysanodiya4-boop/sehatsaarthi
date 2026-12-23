import colors from "tailwindcss/colors";

/**
 * Light and dark mode without touching every page: the same class names (bg-white, text-slate-900...)
 * read a CSS variable, and only the variables change when <html> has the "dark" class.
 * Light values are exactly Tailwind's own. Dark values apply on screen only, so prints stay light.
 */
type Rgb = [number, number, number];

const PAGE: Rgb = [13, 20, 16];
const CARD: Rgb = [22, 32, 26];

const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as Rgb;
const css = (c: Rgb) => c.join(" ");

const BRAND: Record<string, Rgb> = {
  "50": [241, 247, 242], "100": [221, 237, 224], "200": [188, 219, 194], "300": [143, 194, 154],
  "400": [95, 162, 112], "500": [63, 133, 82], "600": [48, 107, 65], "700": [39, 86, 54],
  "800": [33, 69, 45], "900": [28, 57, 38], "950": [14, 32, 20],
};
const HUES = ["amber", "blue", "cyan", "emerald", "indigo", "orange", "purple", "red", "rose", "sky", "teal", "violet"] as const;

const light: Record<string, string> = { "--card": "255 255 255", "--line": "229 231 235" };
const dark: Record<string, string> = { "--card": css(CARD), "--line": "47 63 54", "--cream": css(PAGE) };

type Shades = Record<string, string>;
const bg: Record<string, Shades> = {};
const text: Record<string, Shades> = {};
const border: Record<string, Shades> = {};

function add(group: Record<string, Shades>, kind: string, hue: string, shade: string, lightValue: string, darkValue: Rgb) {
  const name = `--${kind}-${hue}-${shade}`;
  light[name] = lightValue;
  dark[name] = css(darkValue);
  (group[hue] ??= {})[shade] = `rgb(var(${name}) / <alpha-value>)`;
}

// Coloured families: pale surfaces become deep tints, dark text becomes pale.
for (const hue of ["brand", ...HUES]) {
  const shade = (s: string): Rgb => (hue === "brand" ? BRAND[s] : hex((colors as unknown as Record<string, Shades>)[hue][s]));
  const lightValue = (s: string) => (hue === "brand" ? `var(--brand-${s})` : css(shade(s)));
  for (const [s, t] of [["50", 0.12], ["100", 0.2], ["200", 0.3]] as const) add(bg, "bg", hue, s, lightValue(s), mix(CARD, shade("500"), t));
  for (const [s, t] of [["100", 0.28], ["200", 0.36], ["300", 0.5]] as const) add(border, "bd", hue, s, lightValue(s), mix(CARD, shade("500"), t));
  for (const [s, to] of [["600", "400"], ["700", "300"], ["800", "200"], ["900", "100"], ["950", "50"]] as const) add(text, "tx", hue, s, lightValue(s), shade(to));
}
// Main green buttons are a little brighter so they stand out on dark cards.
add(bg, "bg", "brand", "700", "var(--brand-700)", [50, 114, 71]);
add(bg, "bg", "brand", "800", "var(--brand-800)", [42, 97, 60]);
add(border, "bd", "brand", "600", "var(--brand-600)", BRAND["400"]);
add(border, "bd", "brand", "700", "var(--brand-700)", BRAND["400"]);

const slate = colors.slate as unknown as Shades;
const SLATE_BG: Record<string, Rgb> = { "50": [29, 41, 34], "100": [36, 50, 42], "200": [50, 66, 56], "300": [74, 92, 81] };
const SLATE_LINE: Record<string, Rgb> = { "100": [38, 52, 44], "200": [47, 63, 54], "300": [68, 87, 76], "900": [120, 148, 132] };
// slate-950 text is ink for bright yellow/green buttons and never changes.
const SLATE_TEXT: Record<string, Rgb> = {
  "500": [152, 170, 160], "600": [172, 188, 179], "700": [196, 209, 202], "800": [219, 229, 223], "900": [238, 243, 240],
};
for (const s in SLATE_BG) add(bg, "bg", "slate", s, css(hex(slate[s])), SLATE_BG[s]);
for (const s in SLATE_LINE) add(border, "bd", "slate", s, css(hex(slate[s])), SLATE_LINE[s]);
for (const s in SLATE_TEXT) add(text, "tx", "slate", s, css(hex(slate[s])), SLATE_TEXT[s]);
light["--solid"] = css(hex(slate["900"]));
dark["--solid"] = "70 97 81";

type AlphaArg = { opacityValue?: string };
// Tailwind accepts colour functions, but its types only list strings.
const solidOnly = (threshold: number, normal: string, themed: string) =>
  (({ opacityValue }: AlphaArg) => {
    const alpha = Number(opacityValue);
    const isFaint = Number.isFinite(alpha) && alpha < threshold;
    return `rgb(${isFaint ? normal : `var(${themed})`} / ${opacityValue ?? 1})`;
  }) as unknown as string;
// "bg-white/10" is a glass effect on green panels and stays white; "bg-white" is a card.
const white = solidOnly(0.45, "255 255 255", "--card");
// "bg-slate-900/60" is the shade behind pop-ups and stays dark; "bg-slate-900" is a selected button.
const slate900 = solidOnly(0.9, css(hex(slate["900"])), "--solid");

export const themeColors = {
  backgroundColor: { ...bg, white, slate: { ...bg.slate, "900": slate900 } },
  gradientColorStops: { ...bg, brand: { "50": bg.brand["50"], "100": bg.brand["100"], "200": bg.brand["200"] }, white: "rgb(var(--card) / <alpha-value>)" },
  textColor: text,
  borderColor: { ...border, DEFAULT: "rgb(var(--line) / <alpha-value>)" },
  divideColor: border,
  ringColor: border,
  accentColor: { brand: { "700": "rgb(var(--bd-brand-700) / <alpha-value>)" } },
};

export const themeVariables = {
  ":root": light,
  "@media screen": { "html.dark": dark },
};
