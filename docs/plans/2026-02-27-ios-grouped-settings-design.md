# iOS Grouped Settings Redesign

**Date:** 2026-02-27
**Status:** Approved
**Scope:** You tab redesign + UI standards update

## Problem

The mobile app's settings/profile screens feel flat and boring. Edge-to-edge bordered rows, tiny section headers, and a plain white background create a utility-panel feel rather than a premium iOS experience.

## Design Direction

Apple Settings style — rounded grouped cards on a muted background, better typography weight hierarchy, and a prominent profile card. Uses existing color tokens (no new colors needed).

## Changes

### 1. Screen Background

Switch settings screens from `bg-background` (white/dark) to `bg-muted` (`#f5f5f5` light / `#282828` dark). This creates the visual layer separation that defines iOS grouped settings.

### 2. Grouped Cards (new `SettingsGroup` component)

Replace `border-y border-border` edge-to-edge blocks with:

```tsx
<SettingsGroup>
  <SettingsRow icon="lock" label="Password" onPress={...} />
  <SettingsRow icon="mail" label="Email" onPress={...} />
  <SettingsRow icon="send" label="Invites" onPress={...} />
</SettingsGroup>
```

Styling: `rounded-xl bg-card mx-4 overflow-hidden` with auto-inserted inset separators between children.

### 3. Profile Card

Profile header becomes a tappable card at the top:

```
┌──────────────────────────────────┐
│  [Avatar]  Keegan S              │
│            keegan@email.com    > │
└──────────────────────────────────┘
```

- Horizontal layout: avatar left, name + email right, chevron far right
- Tapping navigates to Edit Profile
- Rounded card style matching other groups
- Larger presence than current centered layout

### 4. Typography Weight Hierarchy

| Element | Before | After |
|---------|--------|-------|
| Page title | `text-2xl font-bold` | `text-3xl font-bold` |
| Profile name (in card) | `text-xl font-semibold` | `text-lg font-semibold` (horizontal layout) |
| Section headers | unchanged | padding adjusted for grouped cards |
| Row labels | unchanged | unchanged |

### 5. Settings Row Refinements

- Vertical padding: `py-3.5` → `py-4` (more breathing room)
- Background: remove explicit `bg-card` (inherited from SettingsGroup)
- Everything else stays the same

### 6. Section Header Adjustments

- Padding adjusted to `px-5 pt-6 pb-1.5` to align with inset grouped cards
- Typography unchanged (already good)

### 7. ScreenLayout Update

Add `variant` prop:
- `default` — current `bg-background` (for content screens, forms)
- `grouped` — `bg-muted` (for settings-style screens)

## Components Modified

| Component | Change |
|-----------|--------|
| `ScreenLayout` | Add `variant="grouped"` prop |
| `SectionHeader` | Adjust padding for grouped card alignment |
| `SettingsRow` | Slightly more vertical padding, remove bg-card |
| `Avatar` | No change |
| `PageHeader` | Page title text-2xl → text-3xl |

## Components Created

| Component | Purpose |
|-----------|---------|
| `SettingsGroup` | Rounded card wrapper that auto-inserts separators between children |

## Screens Modified

| Screen | Change |
|--------|--------|
| `you/index.tsx` | Full redesign using new grouped pattern |

## Files Updated

| File | Change |
|------|--------|
| `UI_STANDARDS.md` | Add grouped settings pattern, update typography, update spacing |
| `CLAUDE.md` | Reference new SettingsGroup component |

## What Stays the Same

- Color tokens (existing `muted`, `card`, `border` tokens are sufficient)
- Icon set (Feather)
- Press feedback (`active:opacity-80`)
- Dark mode (all tokens already have dark variants)
- Tab bar
- Detail/form screens (Edit Profile, Password, Email, etc.)
