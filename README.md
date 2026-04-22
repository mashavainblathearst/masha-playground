# ELLE-ALTA Virtual Try-On Prototype

An interactive ELLE x ALTA virtual try-on prototype. Vanilla HTML / CSS / JavaScript, no build step.

## Flow

Fashion editorial article &rarr; "Lookbook" overlay &rarr; journey selection + email capture &rarr; avatar-creation onboarding (4 steps) &rarr; loading ad &rarr; AI-avatar shopping view.

Inside the shopping view the user can:

- Toggle between the avatar composite and a categorized product grid.
- Open a hamburger menu (morphs to &times;) for secondary navigation.
- Expand the fanned product stack into a labelled vertical column.
- Swap products per row (single-select for tops / bottoms / shoes, multi-select up to 3 for accessories).
- Hit **Try on now** to replay the loading ad and reveal a new avatar composite with the updated outfit.

## Live demo

_Set after enabling GitHub Pages &mdash; will be_ `https://mashavainblathearst.github.io/masha-playground/`

## Run it locally

Any static file server works:

```bash
python3 -m http.server 5173
# then open http://localhost:5173
```

## Files

- `index.html` &mdash; all markup for the article, lookbook overlay, onboarding, loading ad, avatar view, menu, and product grid.
- `styles.css` &mdash; custom properties, `@font-face` declarations, mobile-first layout, animations, overlay z-index stack.
- `javascript.js` &mdash; IIFE that orchestrates overlay open/close, product selection state, look swaps, loading-screen replay, and hamburger menu.
- `assets/` &mdash; avatar composites, onboarding screens, product photography, loading ad (`.mov`), hero image.
- `fonts/` &mdash; Modern MT Pro Extended and Neue Haas Unica Pro (licensed).
