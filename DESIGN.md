# Design System Document

## 1. Overview & Creative North Star: "The Cognitive Sanctuary"

This design system is built upon the concept of **The Cognitive Sanctuary**. Unlike traditional "dashboard-heavy" learning platforms that clutter the interface with widgets and rigid grids, this system treats the digital environment as a high-end editorial experience. It is designed to lower cognitive load while elevating the user’s sense of progress.

The aesthetic avoids the "generic SaaS" look by embracing **Intentional Asymmetry** and **Tonal Depth**. We replace harsh structural lines with soft transitions of color and light. The experience should feel like walking into a modern, quiet library: professional, authoritative, but deeply welcoming. By using high-contrast typography scales and overlapping "glass" layers, we create an interface that feels alive and adaptive to the learner's journey.

---

## 2. Colors & Surface Philosophy

The palette leverages deep, trustworthy blues anchored by vibrant, motivational accents. However, the application of these colors must be sophisticated.

### The "No-Line" Rule
**Traditional 1px solid borders are strictly prohibited for sectioning.** To define boundaries, designers must use background color shifts or tonal transitions. For example, a `surface-container-low` section should sit directly against a `surface` background to create a "soft edge."

### Surface Hierarchy & Nesting
Treat the UI as a series of physical layers. Use the surface tiers to create "nested" depth without shadows:
*   **Base:** `surface` (#faf8ff) for the primary canvas.
*   **Secondary Zones:** `surface-container-low` (#f3f3fe) for sidebar or background groupings.
*   **Interactive Focus:** `surface-container-lowest` (#ffffff) for the highest-priority content cards, creating a natural "lift."

### The "Glass & Gradient" Rule
To move beyond a flat UI, main CTAs and Hero sections should utilize **Signature Textures**. 
*   **CTAs:** Transition from `primary` (#003fb1) to `primary-container` (#1a56db) using a 135-degree linear gradient.
*   **Floating Elements:** Use Glassmorphism for overlays. Apply `surface` at 70% opacity with a `24px` backdrop-blur to allow underlying content to "bleed" through softly.

---

## 3. Typography: Editorial Authority

We use two distinct sans-serifs to balance technical precision with human warmth.

*   **Display & Headlines (Manrope):** Chosen for its geometric yet friendly curves. High-scale ratios (e.g., `display-lg` at 3.5rem) should be used with generous letter-spacing (-0.02em) to create an "Editorial" feel.
*   **Body & Labels (Inter):** The workhorse for readability. Inter’s high x-height ensures that complex educational content remains legible even at `body-sm`.

**Typography Hierarchy:**
*   **Display (LG/MD/SM):** Reserved for high-impact motivational moments or module titles.
*   **Headline:** Used for section headers. Always pair a `headline-md` with a `body-md` in `on-surface-variant` for a sophisticated contrast.
*   **Title:** For card titles and navigation.
*   **Label:** Used exclusively for metadata and micro-copy.

---

## 4. Elevation & Depth: Tonal Layering

Shadows and lines are crutches; we use light and layering.

*   **The Layering Principle:** Place a `surface-container-lowest` card (Pure White) on a `surface-container` (#ededf8) background. This creates a "Paper-on-Table" effect that is cleaner than any drop shadow.
*   **Ambient Shadows:** If a component must float (e.g., a Modal), use a shadow with a blur of `40px` at 6% opacity, tinted with `primary` (#003fb1) rather than black.
*   **The "Ghost Border" Fallback:** If a border is required for accessibility (e.g., in high-contrast modes), use the `outline-variant` token at **20% opacity**. Never use 100% opaque borders.

---

## 5. Components

### Buttons
*   **Primary:** Gradient from `primary` to `primary-container`. Corner radius: `full` (9999px) for a friendly, approachable feel.
*   **Secondary:** `secondary-container` (#86f2e4) with `on-secondary-container` (#006f66) text. No border.
*   **Tertiary:** Text-only using `primary` color, bold weight, with a `0.5rem` hover padding shift.

### Cards & Lists
*   **The "No-Divider" Rule:** Forbid the use of horizontal rules (`<hr>`). Separate list items using the **Spacing Scale** (e.g., `1.4rem` gap) or by alternating background tints between `surface` and `surface-container-low`.
*   **Adaptive Cards:** Use `xl` (1.5rem) roundedness for main content cards to emphasize the "friendly" brand pillar.

### Inputs & Fields
*   **Surface:** Use `surface-container-high` (#e7e7f3) for the input track. 
*   **Active State:** Transitions to a `2px` "Ghost Border" using `surface-tint` (#1353d8). 
*   **Error:** Use `error` (#ba1a1a) for text, but the background should remain `error_container` (#ffdad6) to keep the UI from feeling "aggressive."

### Progress Indicators (The "Adaptive Learner" Component)
*   A custom component using a `secondary` (#006a61) track with a `tertiary` (#694100) "glow" at the leading edge to signal high-energy motivation and progress.

---

## 6. Do’s and Don’ts

### Do
*   **Do** use intentional asymmetry. For example, a 2-column layout where the left column is 65% width and the right is 35% creates a more premium, editorial feel than a 50/50 split.
*   **Do** embrace whitespace. Use the `8` (2.75rem) and `10` (3.5rem) spacing tokens between major sections to let the content breathe.
*   **Do** use `tertiary` (Orange) sparingly—only for "Success" or "Achievement" moments to maintain its motivational impact.

### Don't
*   **Don't** use black (#000000) for text. Use `on-surface` (#191b23) to keep the contrast high but the "vibe" soft.
*   **Don't** use traditional "Material Design" cards with heavy shadows. This system relies on background color shifts for hierarchy.
*   **Don't** cram information. If a screen feels full, use a "Glass" drawer to tuck secondary information away.

---

## 7. Spacing & Rhythm

All layouts must follow the defined **Spacing Scale**. 
*   Use `3` (1rem) for internal component padding.
*   Use `6` (2rem) for card-to-card gaps.
*   Use `12` (4rem) for page margins to create a focused "Safe Zone" for learning.

By adhering to these rules, this design system ensures that the adaptive learning platform feels less like a tool and more like a premium, encouraging mentor.
