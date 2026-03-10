# Mobile UI Design Standards

Comprehensive UI design reference for the {app-name} mobile app (Expo/React Native + NativeWind).

**Design language:** Minimal, airy, clean. Lots of whitespace, subtle borders, flat design. Mirrors the web app's ShadCN aesthetic adapted for native.

## Design Tokens

### Semantic Colors

Defined in `global.css` as CSS variables, mapped in `tailwind.config.js`.

**Core tokens (already exist):**

| Token | Light | Dark | Use |
|-------|-------|------|-----|
| `background` | `#ffffff` | `#171717` | Screen backgrounds |
| `foreground` | `#171717` | `#fafafa` | Primary text |
| `card` / `card-foreground` | `#ffffff` / `#171717` | `#1e1e1e` / `#fafafa` | Card surfaces |
| `primary` / `primary-foreground` | `#171717` / `#fafafa` | `#fafafa` / `#171717` | CTAs, active states |
| `secondary` / `secondary-foreground` | `#f5f5f5` / `#171717` | `#282828` / `#fafafa` | Less prominent actions |
| `muted` / `muted-foreground` | `#f5f5f5` / `#737373` | `#282828` / `#a3a3a3` | Subtle backgrounds, secondary text |
| `accent` / `accent-foreground` | `#f5f5f5` / `#171717` | `#282828` / `#fafafa` | Hover/highlight states |
| `destructive` / `destructive-foreground` | `#dc2626` / `#ffffff` | `#dc2626` / `#ffffff` | Delete, error, danger |
| `border` | `#e5e5e5` | `#373737` | Dividers, borders |
| `input` | `#e5e5e5` | `#373737` | Input borders |
| `ring` | `#171717` | `#d4d4d4` | Focus indicators |

**Status tokens:**

| Token | Light | Dark | Use |
|-------|-------|------|-----|
| `success` / `success-foreground` | `#16a34a` / `#ffffff` | `#22c55e` / `#ffffff` | Active status, accepted invites, confirmations |
| `warning` / `warning-foreground` | `#d97706` / `#ffffff` | `#f59e0b` / `#ffffff` | Pending status, caution states |
| `info` / `info-foreground` | `#2563eb` / `#ffffff` | `#3b82f6` / `#ffffff` | Informational badges, hints |

### `useThemeColor()` Hook

For props that can't take Tailwind classes (icon `color`, `ActivityIndicator`, `placeholderTextColor`), use the `useThemeColor()` hook:

```tsx
import { useThemeColor } from "@/hooks/use-theme-color";

const mutedFg = useThemeColor("muted-foreground");
// returns "rgb(115, 115, 115)" in light, "rgb(163, 163, 163)" in dark

<Feather name="chevron-right" size={18} color={mutedFg} />
```

**Never hardcode RGB color values.** Always use Tailwind classes or `useThemeColor()`.

### Color Usage Rules

| Token | Use for |
|-------|---------|
| `primary` | CTAs, active states, buttons |
| `secondary` | Less prominent actions |
| `muted` | Subtle backgrounds, helper text |
| `destructive` | Delete actions, error states |
| `success` | Active/accepted status badges |
| `warning` | Pending status badges |
| `info` | Informational badges |

### Text Color Hierarchy

| Level | Class |
|-------|-------|
| Primary text | `text-foreground` (default) |
| Secondary text | `text-muted-foreground` |
| Disabled/placeholder | `text-muted-foreground/50` |

## Typography

### Heading & Text Scale

| Level | Classes | Use |
|-------|---------|-----|
| **Page title** | `text-3xl font-bold text-foreground` | One per screen, top-left |
| **Section heading** | `text-xs font-semibold uppercase tracking-wider text-muted-foreground` | Group labels (SectionHeader) |
| **Card/row title** | `text-base font-medium text-foreground` | Titles within cards, list item primary text |
| **Body** | `text-sm text-foreground` | Default content text |
| **Secondary** | `text-sm text-muted-foreground` | Descriptions, helper text |
| **Caption** | `text-xs text-muted-foreground` | Fine print, relative times, metadata |

### Font Weight Rules

| Weight | Use |
|--------|-----|
| `font-bold` | Page titles only |
| `font-semibold` | Section headers, emphasized items (unread notifications) |
| `font-medium` | Labels, row titles, interactive text |
| Normal (no class) | Everything else |

### Text Sizing Rule

`text-sm` (14px) is the default body text size. `text-base` (16px) is used only for emphasized row labels and input text. Do not use `text-base` for general body content.

## Spacing

### Screen-Level Spacing

| Area | Value | Class |
|------|-------|-------|
| Screen horizontal padding | 24px | `px-6` |
| Page header top padding | 16px | `pt-4` |
| Page header bottom padding | 8px | `pb-2` |
| Content bottom padding | 32px | `pb-8` |

### Internal Spacing

| Context | Value | Class |
|---------|-------|-------|
| Between major sections | 24px | `gap-6` |
| Between form fields | 16px | `gap-4` |
| Between list items | 12px | `gap-3` |
| Inside cards | 16px | `p-4` |
| Button below form | 24px | `mt-6` |

### Key Principle

Screen horizontal padding (`px-6`) is applied by content areas, not by the layout wrapper. This allows settings lists with bordered rows to extend edge-to-edge while other content stays padded.

## Layout Primitives

### `ScreenLayout`

The standard wrapper for every screen:

```tsx
<ScreenLayout>           {/* tab screen with scrolling */}
<ScreenLayout hasForm>   {/* form screen with keyboard avoidance */}
<ScreenLayout scroll={false}> {/* FlatList screen, no ScrollView */}
<ScreenLayout variant="grouped">  {/* settings screen with muted background */}
```

Provides: `SafeAreaView` (edges=["top"]) + optional `KeyboardAvoidingView` + optional `ScrollView` with `pb-8` bottom padding.

### `PageHeader`

Standardized title area for tab screens:

```tsx
<PageHeader title="Home" subtitle="Welcome, Keegan" />
<PageHeader title="Notifications" rightAction={<MarkAllButton />} />
```

Structure: `View (px-6 pt-4 pb-2)` with title row (title + optional rightAction) and optional subtitle.

### `ScreenHeader`

Back button + title for detail screens pushed onto a stack. No bottom border (minimal/airy).

```tsx
<ScreenHeader title="Edit Profile" />
```

## Component Library

All components live in `components/ui/`.

### Button

Variants: `default`, `outline`, `ghost`, `destructive`
Sizes: `sm`, `default`, `lg`

```tsx
<Button onPress={save}>Save Changes</Button>
<Button variant="outline" icon="plus">Add Item</Button>
<Button variant="destructive" loading>Deleting...</Button>
```

Props: `variant`, `size`, `icon` (Feather icon name), `loading`, `disabled`, `onPress`, `children` (string or ReactNode).

Press feedback: `active:opacity-80`.

### Input

Text input with label and error support.

```tsx
<Input label="Email" error={errors.email} keyboardType="email-address" />
```

Uses `useThemeColor()` for placeholder color. Focus state shows `border-ring`.

### Card

Container for grouped content.

```tsx
<Card>
  <CardHeader title="Invite Stats" description="Your referral activity" />
  <CardContent>
    {/* content */}
  </CardContent>
</Card>
```

Style: `rounded-xl border border-border bg-card p-4`. No shadows.

### Badge

Status and label indicator.

Variants: `default`, `secondary`, `destructive`, `success`, `warning`, `outline`

```tsx
<Badge variant="success">Active</Badge>
<Badge variant="warning">Pending</Badge>
<Badge variant="destructive">Suspended</Badge>
```

Structure: `rounded-full px-2.5 py-0.5` with `text-xs font-medium`.

### EmptyState

Centered placeholder when no data exists.

```tsx
<EmptyState
  icon="bell"
  title="No notifications"
  description="You're all caught up"
  action={{ label: "Refresh", onPress: refetch }}
/>
```

### SettingsRow

Tappable row for settings lists with icon, label, value, and chevron.

```tsx
<SettingsRow icon="lock" label="Password" onPress={goToPassword} />
<SettingsRow icon="log-out" label="Sign Out" destructive showChevron={false} />
```

### SettingsGroup

Rounded card container for settings rows. Auto-inserts inset separators between children. Filters out null/undefined children for conditional rows.

```tsx
<SettingsGroup>
  <SettingsRow icon="lock" label="Password" onPress={...} />
  <SettingsRow icon="mail" label="Email" onPress={...} />
</SettingsGroup>
```

Style: `rounded-xl bg-card mx-4 overflow-hidden`. Used with `ScreenLayout variant="grouped"` for the iOS grouped settings aesthetic.

### SectionHeader

Uppercase group label for settings sections.

```tsx
<SectionHeader title="Account" />
```

### Separator

Divider line, optionally inset for list contexts.

```tsx
<Separator />          {/* full-width */}
<Separator inset />    {/* indented, for between settings rows */}
```

### Avatar

User avatar with image or initials fallback.

Sizes: `sm` (32px), `default` (48px), `lg` (80px)

```tsx
<Avatar firstName="Keegan" lastName="S" imageUrl={url} size="lg" />
```

### Switch

Toggle control for preferences.

```tsx
<Switch checked={enabled} onCheckedChange={setEnabled} />
```

## Screen Patterns

### Tab Screen (Home, Notifications, You)

```tsx
<ScreenLayout>
  <PageHeader title="Screen Name" subtitle="Optional subtitle" />
  <View className="px-6 gap-6">
    {/* content */}
  </View>
</ScreenLayout>
```

### Detail/Form Screen (Edit Profile, Password, Email)

```tsx
<ScreenLayout hasForm>
  <ScreenHeader title="Edit Profile" />
  <View className="px-6 py-6 gap-4">
    <Input label="First Name" value={name} onChangeText={setName} />
    <Input label="Last Name" value={last} onChangeText={setLast} />
    <Button className="mt-6" onPress={save} loading={saving}>
      Save Changes
    </Button>
  </View>
</ScreenLayout>
```

### Settings List Screen (You hub)

```tsx
<ScreenLayout variant="grouped">
  <PageHeader title="You" />
  {/* Profile card */}
  <Pressable className="mx-4 mt-2 flex-row items-center rounded-xl bg-card p-4 active:opacity-80">
    <Avatar ... size="default" />
    <View className="ml-3 flex-1">
      <Text className="text-lg font-semibold text-foreground">{name}</Text>
      <Text className="text-sm text-muted-foreground">{email}</Text>
    </View>
    <Feather name="chevron-right" size={18} color={mutedFg} />
  </Pressable>

  {/* Settings sections with grouped cards */}
  <SectionHeader title="Account" />
  <SettingsGroup>
    <SettingsRow icon="lock" label="Password" onPress={...} />
    <SettingsRow icon="mail" label="Email" onPress={...} />
  </SettingsGroup>
</ScreenLayout>
```

### FlatList Screen (Notifications, Admin Users)

```tsx
<ScreenLayout scroll={false}>
  <PageHeader title="Notifications" rightAction={...} />
  <FlatList
    data={items}
    renderItem={...}
    refreshControl={<RefreshControl ... />}
    ListEmptyComponent={<EmptyState icon="bell" title="All caught up" />}
  />
</ScreenLayout>
```

## Creating New Components

Follow these rules to maintain visual consistency:

1. **Use semantic color tokens only** — never hardcode RGB/hex values. Use Tailwind classes for views/text, `useThemeColor()` for icon colors and other native props.

2. **Follow the typography scale** — do not invent new text sizes. Pick from the 6 levels defined above.

3. **Match existing component patterns:**
   - Define variant/size maps as `Record<VariantName, string>` at the top of the file
   - Export a single named function component
   - Accept `className` prop for overrides
   - Use consistent prop naming (`variant`, `size`, `onPress`, `disabled`, `loading`)

4. **Spacing conventions:**
   - Screen padding: `px-6` (applied by content, not layout)
   - Inner gaps: `gap-4` (forms), `gap-3` (lists), `gap-6` (sections)

5. **Press feedback:** All interactive elements get `active:opacity-80`.

6. **Dark mode:** Every component must work in both light and dark themes. Test both.

7. **Touch targets:** Minimum 44px height for tappable elements (iOS HIG recommendation).

8. **Extract when repeated:** If a pattern appears on 2+ screens, extract it into `components/ui/`.

9. **File structure:** One component per file in `components/ui/`. Types can be inline for simple components or in a separate `-types.ts` file for complex ones.

## Icons

Use `@expo/vector-icons` Feather set exclusively. Standard sizes:
- 16px — inside badges, small indicators
- 20px — settings row icons, inline icons
- 24px — navigation icons, screen headers
- 48px — empty state illustrations
