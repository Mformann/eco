import { createContext, useContext, useState, useEffect, useMemo } from "react";
import { getPublicSettings } from "../api/settings.js";
import { getItem, setItem } from "../lib/storage.js";

const ThemeContext = createContext(null);

const CACHE_KEY = "pack_theme";

function hexToRgb(hex) {
  if (!hex || typeof hex !== "string" || !/^#?[0-9a-fA-F]{6}$/.test(hex)) {
    return "30 58 138"; // default brand-blue
  }
  const h = hex.replace("#", "");
  const n = parseInt(h, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/** Relative luminance (WCAG 2.x formula). Returns 0..1 where 0=black, 1=white. */
// eslint-disable-next-line react-refresh/only-export-components
export function luminance(hex) {
  if (!hex || typeof hex !== "string") return 0;
  const h = hex.replace("#", "");
  if (h.length !== 6) return 0;
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const toLinear = (c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** Returns true when a colour is "light" enough that text on it should be dark. */
function isLightColor(hex) {
  return luminance(hex) > 0.35;
}

function scaleToPx(s) {
  return { small: "14px", medium: "16px", large: "18px" }[s] || "16px";
}

function fontStackFor(f) {
  const m = {
    Inter: "'Inter', system-ui, sans-serif",
    Poppins: "'Poppins', system-ui, sans-serif",
    Roboto: "'Roboto', system-ui, sans-serif",
    "Open Sans": "'Open Sans', system-ui, sans-serif",
    Lato: "'Lato', system-ui, sans-serif",
    System: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  };
  return m[f] || m.Inter;
}

const _injectedFonts = new Set();
function ensureFontLoaded(family) {
  if (typeof document === "undefined") return;
  if (!family || family === "System") return;
  if (_injectedFonts.has(family)) return;
  if (document.querySelector(`link[data-theme-font="${family}"]`)) {
    _injectedFonts.add(family);
    return;
  }
  const slug = family.replace(/\s+/g, "+");
  const href = `https://fonts.googleapis.com/css2?family=${slug}:wght@400;500;600;700&display=swap`;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.setAttribute("data-theme-font", family);
  document.head.appendChild(link);
  _injectedFonts.add(family);
}

function applyThemeVars(theme) {
  const root = document.documentElement;
  root.style.setProperty("--theme-primary-rgb", hexToRgb(theme.primary));
  root.style.setProperty("--theme-accent-rgb", hexToRgb(theme.accent));
  root.style.setProperty("--theme-primary", theme.primary);
  root.style.setProperty("--theme-accent", theme.accent);
  root.style.setProperty(
    "--theme-gradient-from",
    theme.gradientFrom || theme.primary,
  );
  root.style.setProperty(
    "--theme-gradient-to",
    theme.gradientTo || theme.primary,
  );
  root.style.setProperty(
    "--theme-accent-gradient-from",
    theme.accentGradientFrom || theme.accent,
  );
  root.style.setProperty(
    "--theme-accent-gradient-to",
    theme.accentGradientTo || theme.accent,
  );
  root.style.setProperty("--theme-text", theme.textColor || "#111827");
  root.style.setProperty("--theme-heading", theme.headingColor || "#111827");
  root.style.setProperty("--theme-font-size-base", scaleToPx(theme.fontScale));
  root.style.setProperty("--theme-font-family", fontStackFor(theme.fontFamily));
  ensureFontLoaded(theme.fontFamily);
}

const DEFAULT_THEME = {
  primary: "#1E3A8A",
  accent: "#F97316",
  patternType: "solid",
  gradientFrom: "",
  gradientTo: "",
  accentGradientFrom: "",
  accentGradientTo: "",
  textColor: "#111827",
  headingColor: "#111827",
  fontScale: "medium",
  fontFamily: "Inter",
};

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    try {
      const cached = getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        applyThemeVars(parsed);
        return parsed;
      }
    } catch {
      /* ignore */
    }
    applyThemeVars(DEFAULT_THEME);
    return DEFAULT_THEME;
  });

  useEffect(() => {
    getPublicSettings()
      .then((s) => {
        if (!s.themePrimary) return;
        const next = {
          primary: s.themePrimary,
          accent: s.themeAccent,
          patternType: s.themePatternType || "solid",
          gradientFrom: s.themeGradientFrom || "",
          gradientTo: s.themeGradientTo || "",
          accentGradientFrom: s.themeAccentGradientFrom || "",
          accentGradientTo: s.themeAccentGradientTo || "",
          textColor: s.themeTextColor || "#111827",
          headingColor: s.themeHeadingColor || "#111827",
          fontScale: s.themeFontScale || "medium",
          fontFamily: s.themeFontFamily || "Inter",
        };
        applyThemeVars(next);
        setTheme(next);
        setItem(CACHE_KEY, JSON.stringify(next));
      })
      .catch(() => {
        /* use cached/default */
      });
  }, []);

  const isGradient = theme.patternType === "gradient";

  const gradientStyle = isGradient
    ? {
        background: `linear-gradient(to bottom right, ${theme.gradientFrom || theme.primary}, ${theme.gradientTo || theme.primary})`,
      }
    : undefined;

  const accentGradientStyle = isGradient
    ? {
        background: `linear-gradient(to right, ${theme.accentGradientFrom || theme.accent}, ${theme.accentGradientTo || theme.accent})`,
      }
    : undefined;

  // Solid-color inline styles (used when NOT in gradient mode)
  const primarySolidStyle = !isGradient
    ? { background: theme.primary }
    : undefined;
  const accentSolidStyle = !isGradient
    ? { background: theme.accent }
    : undefined;

  // Determine background effective colour for text-contrast decisions
  const primaryBg = isGradient
    ? theme.gradientFrom || theme.primary
    : theme.primary;
  const accentBg = isGradient
    ? theme.accentGradientFrom || theme.accent
    : theme.accent;

  const primaryTextColors = useMemo(() => {
    const light = isLightColor(primaryBg);
    return {
      heading: light ? "text-gray-900" : "text-white",
      body: light ? "text-gray-700" : "text-white/80",
      muted: light ? "text-gray-500" : "text-white/60",
    };
  }, [primaryBg]);

  const accentTextColors = useMemo(() => {
    const light = isLightColor(accentBg);
    return {
      heading: light ? "text-gray-900" : "text-white",
      body: light ? "text-gray-700" : "text-white/80",
      muted: light ? "text-gray-500" : "text-white/60",
    };
  }, [accentBg]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isGradient,
        gradientStyle,
        accentGradientStyle,
        primarySolidStyle,
        accentSolidStyle,
        primaryTextColors,
        accentTextColors,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
